---
title: "JMeter Synthesis Report Plugin: Filtered Summary Reports and CLI Exports"
description: "Learn how to use the JMeter Synthesis Report plugin to filter ramp-up and labels, compare it with Summary and Aggregate reports, and export CSVs via CLI."
pubDate: 2026-12-21T12:00:00Z
author: "NaveenKumar Namachivayam"
image: "../../assets/blog/jmeter-synthesis-report-plugin-filtered-reports-cli.png"
imageAlt: "Frosted glassmorphic panes and luminous waves passing through a central filter ring into stacked crystalline bars"
tags: ["JMeter", "JMeter Plugins", "Synthesis Report", "CI/CD", "Reporting", "Performance Testing"]
featured: false
draft: false
---

# JMeter Synthesis Report Plugin: Filtered Summary Reports and CLI Exports

In this blog post, we will see how to use the **JMeter Synthesis Report** plugin to combine the
metrics from JMeter's Summary Report and Aggregate Report into one table, strip ramp-up and helper
samplers out of your numbers, and export clean CSV summaries from the command line in CI. I ran all
the examples below on Apache JMeter 5.6.3 with `jpgc-synthesis` 2.2 and `jpgc-cmd` 2.3 so every
column header, flag, and CSV row matches what you get on disk.

If you have ever stared at a native Summary Report wishing it had a 90th percentile column, or
opened an Aggregate Report only to realize your warmup calls and debug samplers dragged the `TOTAL`
row into nonsense, this plugin fixes both problems in one place.

## 1. What is the JMeter Synthesis Report plugin?

The [Synthesis Report](/plugin/jpgc-synthesis/) plugin (`jpgc-synthesis`) from JMeter-Plugins.org is
a listener and CLI report type that sits between JMeter's built-in Summary Report and Aggregate
Report. According to the
[official Synthesis Report documentation](https://jmeter-plugins.org/wiki/SynthesisReport/), it
gives you 11 columns in one table:

- `Label`
- `# Samples`
- `Average`
- `Min`
- `Max`
- `90% Line` (configurable percentile via `aggregate_rpt_pct1`)
- `Std. Dev.`
- `Error %`
- `Throughput`
- `Received KB/sec`
- `Avg. Bytes`

What makes it stand out from JMeter's built-in listeners is the built-in filter bar at the top of
the panel. You can restrict the table to a specific steady-state window using **Start / End offset
(sec)**, and you can include or exclude sampler labels by comma-separated list or regular
expression. You do not need to edit your JTL file by hand before reading the numbers.

Here are the key package facts from PerfAtlas:

| Item              | Value                                                                       |
| :---------------- | :-------------------------------------------------------------------------- |
| Plugin ID         | `jpgc-synthesis`                                                            |
| Latest version    | `2.2`                                                                       |
| Maven artifact    | `kg.apc:jmeter-plugins-synthesis:2.2`                                       |
| Plugin dependency | `jpgc-filterresults` (installed automatically)                              |
| GUI listener      | `jp@gc - Synthesis Report` (`kg.apc.jmeter.vizualizers.SynthesisReportGui`) |
| Bundled CLI type  | `SynthesisReport` and `AggregateReport` via `JMeterPluginsCMD`              |

Notice that `jpgc-synthesis` depends on [Filter Results Tool](/plugin/jpgc-filterresults/) and also
bundles `kg.apc.jmeter.vizualizers.AggregateReportGui`. That means once you install `jpgc-synthesis`
and the [Command-Line Graph Plotting Tool](/plugin/jpgc-cmd/) (`jpgc-cmd`), you can generate both
`SynthesisReport` and `AggregateReport` CSV tables from any JTL file in a CI job.

## 2. Synthesis Report vs Summary Report vs Aggregate Report

Performance engineers often ask why they should install another table listener when JMeter already
ships two. The short answer is that the two built-in reports split the metrics people actually put
in test sign-off tables, and neither lets you filter ramp-up or noise labels directly.

| Capability / Column   | Built-in Summary Report | Built-in Aggregate Report | jp@gc Synthesis Report |
| :-------------------- | :---------------------- | :------------------------ | :--------------------- |
| Average, Min, Max     | Yes                     | Yes                       | Yes                    |
| Std. Dev.             | Yes                     | No (CSV via plugin: Yes)  | Yes                    |
| 90% Line (or custom)  | No                      | Yes (90%, 95%, 99%)       | Yes (1 configurable)   |
| Median (50% Line)     | No                      | Yes                       | No                     |
| Avg. Bytes            | Yes                     | No                        | Yes                    |
| Start / End offset    | No                      | No                        | Yes                    |
| Include/Exclude regex | No                      | No                        | Yes                    |
| CLI CSV export        | No                      | Yes (with `jpgc-cmd`)     | Yes (with `jpgc-cmd`)  |

Here is the practical rule I use:

- Use **Synthesis Report** when you want one compact table with average, standard deviation, one key
  tail percentile, error rate, throughput, and average payload size, especially when you need to
  drop ramp-up or helper samplers on the fly.
- Use **Aggregate Report** (either in JMeter or via `--plugin-type AggregateReport`) when your SLA
  explicitly requires Median, p95, and p99 side by side in the same CSV.

## 3. Install the Synthesis Report plugin and CLI runner

If you use the JMeter GUI, open **Options > Plugins Manager**, search for **Synthesis Report**, and
click **Apply Changes and Restart JMeter**.

For CI runners, Docker images, and headless Linux machines, install `jpgc-synthesis` together with
`jpgc-cmd` using `PluginsManagerCMD.sh`. I also installed [Dummy Sampler](/plugin/jpgc-dummy/)
(`jpgc-dummy=0.4`) so we can reproduce the exact numbers locally without hitting an external server:

```bash
export JMETER_HOME=/opt/apache-jmeter-5.6.3
"$JMETER_HOME/bin/PluginsManagerCMD.sh" install jpgc-synthesis=2.2,jpgc-cmd=2.3,jpgc-dummy=0.4
```

Plugins Manager automatically resolves and downloads `jpgc-filterresults` along with the required
`jmeter-plugins-cmn-jmeter` and `cmdrunner` libraries. After installation, verify that
`JMeterPluginsCMD.sh` is executable in `$JMETER_HOME/bin`:

```bash
ls -la "$JMETER_HOME/bin/JMeterPluginsCMD.sh" \
       "$JMETER_HOME/lib/ext/jmeter-plugins-synthesis-2.2.jar"
```

If you bake JMeter containers for pipelines, my guide on
[automating plugin installs with PluginsManagerCMD in Docker](/blog/jmeter-plugin-install-automation-pluginsmanagercmd-docker/)
covers pinning these versions inside a Dockerfile.

## 4. Run a realistic test plan to generate a JTL file

To see why filtering matters, let's run a small, self-contained 16-second test plan with 4 virtual
users, a 4-second ramp-up, and four distinct sampler labels:

- `01_Warmup_Health`: fast 15-35 ms health check (noise we do not want in business SLA totals)
- `02_GET_Catalog`: 60-140 ms read endpoint, 100% HTTP 200
- `03_POST_Checkout`: 180-420 ms write endpoint, returns HTTP 503 on every 10th iteration (~10%
  error rate)
- `04_Debug_Check`: 5 ms internal diagnostic sampler

Save this plan as `demo.jmx`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<jmeterTestPlan version="1.2" properties="5.0" jmeter="5.6.3">
  <hashTree>
    <TestPlan guiclass="TestPlanGui" testclass="TestPlan" testname="Synthesis Report Demo">
      <elementProp name="TestPlan.user_defined_variables" elementType="Arguments"
                   guiclass="ArgumentsPanel" testclass="Arguments">
        <collectionProp name="Arguments.arguments"/>
      </elementProp>
    </TestPlan>
    <hashTree>
      <ThreadGroup guiclass="ThreadGroupGui" testclass="ThreadGroup" testname="API Users">
        <intProp name="ThreadGroup.num_threads">4</intProp>
        <intProp name="ThreadGroup.ramp_time">4</intProp>
        <boolProp name="ThreadGroup.scheduler">true</boolProp>
        <stringProp name="ThreadGroup.duration">16</stringProp>
        <stringProp name="ThreadGroup.delay">0</stringProp>
        <elementProp name="ThreadGroup.main_controller" elementType="LoopController">
          <intProp name="LoopController.loops">-1</intProp>
          <boolProp name="LoopController.continue_forever">false</boolProp>
        </elementProp>
      </ThreadGroup>
      <hashTree>
        <kg.apc.jmeter.samplers.DummySampler
          guiclass="kg.apc.jmeter.samplers.DummySamplerGui"
          testclass="kg.apc.jmeter.samplers.DummySampler"
          testname="01_Warmup_Health">
          <boolProp name="WAITING">true</boolProp>
          <boolProp name="SUCCESFULL">true</boolProp>
          <stringProp name="RESPONSE_CODE">200</stringProp>
          <stringProp name="RESPONSE_MESSAGE">OK</stringProp>
          <stringProp name="REQUEST_DATA">GET /health HTTP/1.1</stringProp>
          <stringProp name="RESPONSE_DATA">{"status":"ok"}</stringProp>
          <stringProp name="RESPONSE_TIME">${__Random(15,35)}</stringProp>
          <stringProp name="LATENCY">${__Random(5,12)}</stringProp>
          <stringProp name="CONNECT">2</stringProp>
        </kg.apc.jmeter.samplers.DummySampler>
        <hashTree/>
        <kg.apc.jmeter.samplers.DummySampler
          guiclass="kg.apc.jmeter.samplers.DummySamplerGui"
          testclass="kg.apc.jmeter.samplers.DummySampler"
          testname="02_GET_Catalog">
          <boolProp name="WAITING">true</boolProp>
          <boolProp name="SUCCESFULL">true</boolProp>
          <stringProp name="RESPONSE_CODE">200</stringProp>
          <stringProp name="RESPONSE_MESSAGE">OK</stringProp>
          <stringProp name="REQUEST_DATA">GET /api/v1/catalog HTTP/1.1</stringProp>
          <stringProp name="RESPONSE_DATA">{"items":[{"id":1,"name":"Widget"},{"id":2,"name":"Gadget"}],"total":2}</stringProp>
          <stringProp name="RESPONSE_TIME">${__Random(60,140)}</stringProp>
          <stringProp name="LATENCY">${__Random(20,50)}</stringProp>
          <stringProp name="CONNECT">5</stringProp>
        </kg.apc.jmeter.samplers.DummySampler>
        <hashTree/>
        <kg.apc.jmeter.samplers.DummySampler
          guiclass="kg.apc.jmeter.samplers.DummySamplerGui"
          testclass="kg.apc.jmeter.samplers.DummySampler"
          testname="03_POST_Checkout">
          <boolProp name="WAITING">true</boolProp>
          <boolProp name="SUCCESFULL">true</boolProp>
          <stringProp name="RESPONSE_CODE">${__groovy(vars.getIteration() % 10 != 0 ? "200" : "503")}</stringProp>
          <stringProp name="RESPONSE_MESSAGE">${__groovy(vars.getIteration() % 10 != 0 ? "OK" : "Service Unavailable")}</stringProp>
          <stringProp name="REQUEST_DATA">POST /api/v1/checkout HTTP/1.1</stringProp>
          <stringProp name="RESPONSE_DATA">{"orderId":"ord-94821","status":"accepted"}</stringProp>
          <stringProp name="RESPONSE_TIME">${__Random(180,420)}</stringProp>
          <stringProp name="LATENCY">${__Random(90,180)}</stringProp>
          <stringProp name="CONNECT">8</stringProp>
        </kg.apc.jmeter.samplers.DummySampler>
        <hashTree>
          <ResponseAssertion guiclass="AssertionGui" testclass="ResponseAssertion" testname="Expect HTTP 200">
            <collectionProp name="Asserion.test_strings">
              <stringProp name="49586">200</stringProp>
            </collectionProp>
            <stringProp name="Assertion.test_field">Assertion.response_code</stringProp>
            <boolProp name="Assertion.assume_success">false</boolProp>
            <intProp name="Assertion.test_type">8</intProp>
          </ResponseAssertion>
          <hashTree/>
        </hashTree>
        <kg.apc.jmeter.samplers.DummySampler
          guiclass="kg.apc.jmeter.samplers.DummySamplerGui"
          testclass="kg.apc.jmeter.samplers.DummySampler"
          testname="04_Debug_Check">
          <boolProp name="WAITING">true</boolProp>
          <boolProp name="SUCCESFULL">true</boolProp>
          <stringProp name="RESPONSE_CODE">200</stringProp>
          <stringProp name="RESPONSE_MESSAGE">OK</stringProp>
          <stringProp name="REQUEST_DATA">DEBUG</stringProp>
          <stringProp name="RESPONSE_DATA">debug-ok</stringProp>
          <stringProp name="RESPONSE_TIME">5</stringProp>
          <stringProp name="LATENCY">1</stringProp>
          <stringProp name="CONNECT">0</stringProp>
        </kg.apc.jmeter.samplers.DummySampler>
        <hashTree/>
      </hashTree>
    </hashTree>
  </hashTree>
</jmeterTestPlan>
```

Run the test in non-GUI mode so no listener burns memory during execution (pass `-f` to overwrite
any existing `results.jtl` on reruns):

```bash
"$JMETER_HOME/bin/jmeter" -n -f -t demo.jmx -l results.jtl -j jmeter.log
```

In my run, JMeter recorded **516 samples** across 16 seconds with **11 errors** (2.13% overall).

## 5. Export filtered Synthesis Reports from the CLI

Now let's feed `results.jtl` into `JMeterPluginsCMD.sh` using `--plugin-type SynthesisReport`. See
the [official JMeterPluginsCMD documentation](https://jmeter-plugins.org/wiki/JMeterPluginsCMD/) for
the full parameter reference.

First, export the unfiltered report to establish a baseline:

```bash
"$JMETER_HOME/bin/JMeterPluginsCMD.sh" \
  --generate-csv synthesis-full.csv \
  --input-jtl results.jtl \
  --plugin-type SynthesisReport
```

Here is the exact `synthesis-full.csv` output:

```csv
Label,# Samples,Average,Min,Max,90% Line,Std. Dev.,Error %,Throughput,Received KB/sec,Avg. Bytes
01_Warmup_Health,131,25,15,37,33,5.82,0.00%,8.2,0.12,15.0
02_GET_Catalog,129,98,61,144,129,21.87,0.00%,8.1,0.56,71.0
03_POST_Checkout,129,308,187,418,395,70.15,8.53%,8.1,0.34,43.0
04_Debug_Check,127,5,5,14,6,0.98,0.00%,8.8,0.07,8.0
TOTAL,516,109,5,418,343,125.57,2.13%,32.1,1.07,34.3
```

Look closely at the `TOTAL` row: Average is **109 ms**, Error % is **2.13%**, and Throughput is
**32.1/sec**. Those numbers are heavily distorted by the 258 warmup and debug samples and the
4-second ramp-up period where fewer than 4 users were active.

Now apply steady-state windowing (`--start-offset 4 --end-offset 12`) and exclude the two helper
labels:

```bash
"$JMETER_HOME/bin/JMeterPluginsCMD.sh" \
  --generate-csv synthesis-steady.csv \
  --input-jtl results.jtl \
  --plugin-type SynthesisReport \
  --start-offset 4 \
  --end-offset 12 \
  --exclude-labels "01_Warmup_Health,04_Debug_Check"
```

Here is the exact `synthesis-steady.csv` output:

```csv
Label,# Samples,Average,Min,Max,90% Line,Std. Dev.,Error %,Throughput,Received KB/sec,Avg. Bytes
02_GET_Catalog,82,99,61,144,128,20.49,0.00%,9.0,0.63,71.0
03_POST_Checkout,80,313,191,416,395,69.62,10.00%,9.0,0.38,43.0
TOTAL,162,204,61,416,375,118.32,4.94%,17.8,1.00,57.2
```

Comparing the two `TOTAL` rows shows why unfiltered reports hide regressions:

| Metric (`TOTAL` row) | Unfiltered (`synthesis-full.csv`) | Steady-state filtered (`synthesis-steady.csv`) |
| :------------------- | :-------------------------------- | :--------------------------------------------- |
| Samples              | 516                               | 162                                            |
| Average              | 109 ms                            | 204 ms                                         |
| 90% Line             | 343 ms                            | 375 ms                                         |
| Error %              | 2.13%                             | 4.94%                                          |
| Checkout Error %     | 8.53%                             | 10.00%                                         |
| Catalog Throughput   | 8.1/sec                           | 9.0/sec                                        |

Filtering nearly doubled the reported `TOTAL` average (109 ms to 204 ms) and revealed the true
**10.00%** steady-state failure rate on `03_POST_Checkout`.

You can also match labels with a regular expression and isolate passing transactions using
`--include-label-regex` and `--success-filter`:

```bash
"$JMETER_HOME/bin/JMeterPluginsCMD.sh" \
  --generate-csv synthesis-regex-ok.csv \
  --input-jtl results.jtl \
  --plugin-type SynthesisReport \
  --include-labels "^0[23]_.*" \
  --include-label-regex true \
  --success-filter true
```

That drops the 11 failed checkout samples (129 down to 118) so you can inspect response time
distribution for successful requests separately from fast-failing 503 responses. If you need to save
a filtered JTL file itself for downstream HTML dashboard generation, pair this workflow with the
[JMeter Filter Results Tool](/blog/jmeter-filter-results-tool-remove-ramp-up-filter-jtl-results/).

## 6. Inspecting the filtered report in the JMeter GUI

When you are debugging locally, you do not have to run the CLI every time. Add **Add > Listener >
jp@gc - Synthesis Report** to an empty Test Plan, enter your `Start / End offset (sec)` and
`Exclude labels` in the **Filter settings** bar, point **Filename** at `results.jtl`, and press
Enter to load the file.

![Apache JMeter 5.6.3 showing jp@gc - Synthesis Report with start offset 4, end offset 12, and warmup and debug labels excluded](../../assets/blog/jmeter-synthesis-report-plugin-filtered-reports-cli/synthesis-report-gui.png)

The GUI table produces the exact same numbers as `synthesis-steady.csv`: `02_GET_Catalog` at 82
samples (Avg 99 ms, 90% Line 128 ms), `03_POST_Checkout` at 80 samples (Avg 313 ms, 90% Line 395
ms), and `TOTAL` at 162 samples (Avg 204 ms, 90% Line 375 ms). You can click **Save Table Data** at
the bottom right to export the current view directly to CSV.

## 7. Customize the percentile column and compare with AggregateReport

By default, Synthesis Report displays **90% Line**. Under the hood, `SynthesisReportGui` reads
JMeter's standard `aggregate_rpt_pct1` property. If your team's SLA is written against **p95**
instead of p90, add one line to `$JMETER_HOME/bin/user.properties`:

```properties
aggregate_rpt_pct1=95
```

Re-running the same steady-state `JMeterPluginsCMD.sh` command updates both the header and the
calculated values:

```csv
Label,# Samples,Average,Min,Max,95% Line,Std. Dev.,Error %,Throughput,Received KB/sec,Avg. Bytes
02_GET_Catalog,82,99,61,144,134,20.49,0.00%,9.0,0.63,71.0
03_POST_Checkout,80,313,191,416,399,69.62,10.00%,9.0,0.38,43.0
TOTAL,162,204,61,416,395,118.32,4.94%,17.8,1.00,57.2
```

Remove `aggregate_rpt_pct1=95` from `user.properties` before running the next examples so JMeter
reverts to its default `90% Line` column (leaving `aggregate_rpt_pct1=95` set would cause
`AggregateReport` to emit two `95% Line` columns instead of `90% Line`, and would require changing
`"90% Line"` to `"95% Line"` in the CI script below).

If you need p50, p90, p95, and p99 all at once from the same plugin installation, switch
`--plugin-type` to `AggregateReport`:

```bash
"$JMETER_HOME/bin/JMeterPluginsCMD.sh" \
  --generate-csv aggregate-steady.csv \
  --input-jtl results.jtl \
  --plugin-type AggregateReport \
  --start-offset 4 \
  --end-offset 12 \
  --exclude-labels "01_Warmup_Health,04_Debug_Check"
```

That produces a 13-column CSV with `Median`, `90% Line`, `95% Line`, and `99% Line` (375 ms, 395 ms,
and 409 ms on the `TOTAL` row), while dropping `Avg. Bytes`.

## 8. Wire Synthesis Report into a CI/CD pipeline gate

On PerfAtlas, Synthesis Report sits in the CI/CD Stack alongside the
[JMeter Test Plan Check Tool](/blog/jmeter-test-plan-check-tool/) and the
[JMeter AutoStop Listener](/blog/jmeter-autostop-listener-stop-tests-on-sla-breach/). Test Plan
Check validates the JMX before execution, AutoStop halts runaway failures during execution, and
Synthesis Report turns the raw JTL into a compact CSV artifact you can parse with five lines of
shell or Python after the run:

```bash
#!/usr/bin/env bash
set -euo pipefail

"$JMETER_HOME/bin/JMeterPluginsCMD.sh" \
  --generate-csv synthesis-steady.csv \
  --input-jtl results.jtl \
  --plugin-type SynthesisReport \
  --start-offset 4 \
  --end-offset 12 \
  --exclude-labels "01_Warmup_Health,04_Debug_Check"

python3 - <<'PY'
import csv, sys

with open("synthesis-steady.csv", newline="") as f:
    rows = {r["Label"]: r for r in csv.DictReader(f)}

total = rows["TOTAL"]
samples = int(total["# Samples"])
if samples == 0:
    sys.exit("SLA gate failed: 0 samples matched filters")

p90 = float(total["90% Line"])
err = float(total["Error %"].rstrip("%"))
print(f"Steady-state TOTAL ({samples} samples): p90={p90}ms, error={err}%")

if p90 > 400 or err > 1.0:
    sys.exit("SLA gate failed")
PY
```

With our steady-state CSV (`p90=375ms`, `error=4.94%`), this gate immediately fails the pipeline
build because the checkout error rate breached the 1.0% budget.

## 9. Common pitfalls to watch out for

- **Passing `--generate-png` with `SynthesisReport`:** Synthesis Report is a table, not a chart. If
  you pass `--generate-png`, `JMeterPluginsCMD` throws
  `java.lang.UnsupportedOperationException: This plugin type cannot be saved as image`, and the
  shell wrapper can still exit with code `0`. Always use `--generate-csv` for `SynthesisReport` and
  `AggregateReport`.
- **Leaving the listener enabled during load execution:** Like Aggregate Report, the Synthesis
  Report GUI keeps sample statistics in memory to compute percentiles. Never keep it enabled in a
  JMX during a high-volume load run. Record to a JTL with `-l` and generate the Synthesis Report
  after the run with `JMeterPluginsCMD.sh`.
- **Forgetting `--include-label-regex true` or `--exclude-label-regex true`:** By default,
  `--include-labels` and `--exclude-labels` expect exact comma-separated label names. If you pass a
  regex without the matching `*-regex true` flag, JMeter matches zero labels literally and writes an
  empty `TOTAL` row.
- **Misunderstanding `--start-offset` and `--end-offset`:** Both values are seconds relative to the
  first sample timestamp in the JTL (`timestamp - relativeStartTime`), not wall-clock Unix
  timestamps.

## Conclusion

The JMeter Synthesis Report plugin earns its spot in almost every headless JMeter setup because it
solves two everyday reporting annoyances at once: it puts Average, Std. Dev., 90% Line, Error %,
Throughput, and Avg. Bytes in one table, and it lets you strip ramp-up and helper samplers right
when you generate the CSV. Install `jpgc-synthesis` alongside `jpgc-cmd`, keep listeners out of your
live test runs, and let `JMeterPluginsCMD.sh --plugin-type SynthesisReport` produce the exact
steady-state summary your CI gate and stakeholders actually need.
