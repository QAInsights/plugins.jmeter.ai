---
title: "JMeter Console Status Logger: Monitor Non-GUI Load Tests in CI"
description: "Use JMeter Console Status Logger to monitor non-GUI load tests in CI, read live thread and error counts, and keep JTL and HTML reports for deeper analysis."
pubDate: 2026-12-28T12:00:00Z
author: "NaveenKumar Namachivayam"
image: "../../assets/blog/jmeter-console-status-logger-monitor-non-gui-load-tests.png"
imageAlt: "Floating glass panels with lime and blue waveforms and purple bars on a dark background"
tags: ["JMeter", "JMeter Plugins", "Console Status Logger", "CI/CD", "Load Testing", "Non-GUI Mode"]
featured: false
draft: false
---

In this blog post, we will see how to use the JMeter Console Status Logger to monitor a non-GUI load
test from a CI job log. I reach for it when a run starts, the console goes quiet, and I want to know
whether JMeter is ramping up, finishing samples, or already seeing failures.

The listener gives you short, roughly one-second updates as samples complete. That is useful when
you are watching a run, but it is not the report I use to decide whether the application met its
performance targets. We will run a small example, read the actual output, and see where the plugin
fits alongside JMeter's own summary, the JTL file, and a CI gate.

## 1. What the JMeter Console Status Logger measures

The [JMeter Console Status Logger](/plugin/jpgc-csl/) is a jp@gc listener with the plugin ID
`jpgc-csl`. In non-GUI mode it writes its lines to standard output, not standard error. In the GUI
it sends those same lines to the JMeter logger at INFO level, which normally puts them in
`jmeter.log`. The GUI listener itself is not a live chart or a results table.

The timing detail is easy to miss. The first line prints when the second sample completes, even if
both completed in the same second. After that, the listener groups completed samples by the
wall-clock second. A completion in a new second prints the previous group. There is no background
timer: if no sample completes for eight seconds, you will not get eight empty lines. Its end-of-test
methods do not flush the last group either.

The [official wiki](https://jmeter-plugins.org/wiki/ConsoleStatusLogger/) shows the line layout. Its
example appends a percentage sign to errors, but the
[Java implementation](https://github.com/undera/jmeter-plugins/blob/master/plugins/csl/src/main/java/kg/apc/jmeter/reporters/ConsoleStatusLogger.java)
prints an integer count. I also checked that behavior with Console Status Logger 0.1 on Apache
JMeter 5.6.3. If the console says `Errors: 1`, that means one failed sample, not a 1% error rate.

## 2. Install the listener and add it to the test plan

On a machine that already has JMeter Plugins Manager and its
[command-line runner](https://jmeter-plugins.org/wiki/PluginsManagerAutomated/), install the
listener into the same JMeter installation that will execute the plan:

```bash
"$JMETER_HOME/bin/PluginsManagerCMD.sh" install jpgc-csl
```

I install plugins when I build the runner image, not every time the job starts. That way the test
plan does not depend on a plugin download halfway through a pipeline. For the image setup, see the
guide to
[automating plugin installs in Docker](/blog/jmeter-plugin-install-automation-pluginsmanagercmd-docker/).
If a plan works on your laptop but CI cannot resolve the listener class, check the image or JMeter
installation the job actually uses before changing the XML.

In the JMeter GUI, right-click **Test Plan**, then choose **Add → Listener → jp@gc - Console Status
Logger**. Save the plan. I put one listener at the Test Plan level when I want to see all the
samplers in the run. If I put it under a single Thread Group instead, only the samples in that scope
feed the counters; the thread figures still come from JMeter's engine-wide thread counts. The
listener has no sampling interval field to set.

Here is the listener fragment from the smoke test. The element and the empty `hashTree` are siblings
inside the Test Plan's child `hashTree`, alongside the Thread Group and its own tree:

```xml
<kg.apc.jmeter.reporters.ConsoleStatusLogger
  guiclass="kg.apc.jmeter.reporters.ConsoleStatusLoggerGui"
  testclass="kg.apc.jmeter.reporters.ConsoleStatusLogger"
  testname="jp@gc - Console Status Logger"
  enabled="true"/>
<hashTree/>
```

The default JMeter log file can tell you why a plan did not start, but it is easier to catch a
missing plugin before the load step. The
[JMeter Test Plan Check Tool](/blog/jmeter-test-plan-check-tool/) is useful for that earlier check.
It solves a different problem from watching a test in progress.

## 3. Run a small test and read the live output

I used three local threads, a three-second ramp-up, and eight loops per thread. Instead of calling a
server, I added one JSR223 Sampler with Groovy so the example needs no network. Each sample waits
about 450 milliseconds. The first thread marks its fourth sample as failed so there's an error to
spot without waiting for a real application to break.

```groovy
Thread.sleep(450)
def attempt = (vars.get('attempt') ?: '0').toInteger() + 1
vars.put('attempt', attempt.toString())
if (attempt == 4 && ctx.getThreadNum() == 0) {
    SampleResult.setSuccessful(false)
    SampleResult.setResponseCode('500')
    SampleResult.setResponseMessage('Intentional smoke-test failure')
} else {
    SampleResult.setSuccessful(true)
    SampleResult.setResponseCode('200')
}
```

Run the plan in non-GUI mode. I set `summariser.name` to an empty value just for this example so the
built-in summary does not compete for space in the output:

```bash
jmeter -n -t csl-smoke.jmx -l smoke.jtl -j smoke.log -Jsummariser.name=
```

Here are the lines from one run, with the tabs expanded for readability. Your timings and counts can
vary from one second to the next, especially during ramp-up:

```text
#0  Threads: 1/3  Samples: 1  Latency: 0  Resp.Time: 982  Errors: 0
#1  Threads: 2/3  Samples: 2  Latency: 0  Resp.Time: 452  Errors: 0
#2  Threads: 3/3  Samples: 5  Latency: 0  Resp.Time: 451  Errors: 1
#3  Threads: 3/3  Samples: 8  Latency: 0  Resp.Time: 451  Errors: 0
#4  Threads: 1/3  Samples: 6  Latency: 0  Resp.Time: 450  Errors: 0
```

Here's how I read the third line. `#2` is the elapsed-second marker calculated at the time the line
is printed, relative to the first print, not a sample ID. `3/3` means three active threads on the
last sample in that group, out of three total planned threads. Five samples completed in that group.
Their average elapsed time was 451 ms, and one of them failed. The latency and response-time
averages are reported in whole milliseconds. The synthetic sampler did not set a time to first
response, which is why latency shows zero. There are no min, max, or percentile fields in this
output.

One failed sample out of five is 20% **for that group**, not for the run. The complete JTL had 24
sample rows and one failure, about 4.2%. In fact, the five console lines accounted for only 22
samples because the last group never got flushed. The JMeter command also exited with code zero.
Those are three different signals: live progress, recorded results, and process status.

## 4. Console Status Logger vs JMeter's built-in Summariser

You do not need a plugin just to see some status in non-GUI mode. The built-in Summariser is usually
enough for a long test with a steady workload. I use the plugin when I want to see what happens
across a short ramp or which few seconds of a smoke run had failures.

| Question                           | Console Status Logger                              | Built-in Summariser                                           |
| :--------------------------------- | :------------------------------------------------- | :------------------------------------------------------------ |
| How often can I see a live update? | At a second boundary when another sample completes | Every 30 seconds by default, also driven by completed samples |
| Can I change the interval?         | No setting in the listener                         | Yes, with `summariser.interval`                               |
| What timings does it print?        | Average latency and average response time          | Average, minimum, and maximum elapsed time                    |
| How are failures shown?            | Failed sample count for the printed group          | Failed sample count and percentage                            |
| Is there a final total?            | No                                                 | Yes                                                           |

The
[JMeter properties reference](https://jmeter.apache.org/usermanual/properties_reference.html#summariser)
documents the built-in settings. For instance, try `-Jsummariser.interval=10` if a ten-second
summary would answer your question without another dependency. Leave the built-in summary enabled if
you want its final totals. Just remember that the two listeners use different intervals and their
lines are not meant to match row for row.

## 5. Use it in a CI job without losing the results

For a Bash-based CI step, I stream both output channels into the job log, keep a separate copy for
troubleshooting, and let JMeter write the sample data independently. Use a fresh output directory so
a retry does not reuse old results or a non-empty dashboard directory:

```bash
set -euo pipefail
run_dir="$(mktemp -d "$PWD/jmeter-run.XXXXXX")"
printf 'JMeter artifacts: %s\n' "$run_dir"

jmeter -n -t performance.jmx -l "$run_dir/results.jtl" -j "$run_dir/jmeter.log" \
  -Jsummariser.name= 2>&1 | tee "$run_dir/console.log"

jmeter -g "$run_dir/results.jtl" -o "$run_dir/report"
```

`pipefail` matters. Without it, a successful `tee` can hide the status of a failed JMeter process.
That still does not turn an individual sample failure into a failing job. Upload the JTL, the HTML
dashboard from a successful report generation, and both logs in the CI platform's artifact step. Set
that step to run even when the test step fails so there is something to inspect. If your project
changes the default JTL fields, check the
[Apache JMeter dashboard requirements](https://jmeter.apache.org/usermanual/generating-dashboard.html)
before relying on the reporting step.

Say your CI requirement is a p95 response time below 600 ms and an error rate under 1%. Calculate
those from the relevant JTL samples, not from a string match on `Errors:` or from averaging the
displayed response times. If you want the run to stop during an incident instead of letting it
finish, configure the [AutoStop Listener](/blog/jmeter-autostop-listener-stop-tests-on-sla-breach/)
and verify how your pipeline interprets the stop. Console Status Logger observes; it does not stop
the test or declare a pass.

## 6. Troubleshoot quiet logs and noisy runners

If the log goes quiet during a run, first check whether anything is completing. A single request
that waits 20 seconds before it finishes does not become 20 lines of progress. A fast smoke run can
finish within a second and print no plugin lines at all. For a diagnostic run I use several seconds
of known completions, then compare the job output with the raw JTL and JMeter log.

If the raw console log has lines but the CI web panel updates in bursts, check the runner's log
capture and buffering. The plugin writes to JMeter's standard output in non-GUI mode, but it does
not control when a CI platform forwards that output to the browser. I also check whether another
step redirected standard output into a file before it could reach the job console.

Finally, I don't assume the listener is free at high throughput just because it prints few lines.
The sample callback is synchronized and updates the counters for every sample it receives. At a high
sample rate I compare injector CPU and achieved throughput with and without the listener before
leaving it on. In a distributed run, do not read one console line as a fleet total: the thread
counts come from the reporting JVM and the plugin does not do cross-engine aggregation.

## Conclusion

Use Console Status Logger to answer one live question: is my non-GUI JMeter test making progress,
and what are the latest completed samples telling me? Keep the JTL and HTML report to answer how the
whole run performed, and use an explicit gate to decide whether CI should pass.
