---
title: "JMeter HTTP Simple Table Server: Share Unique Test Data Across Load Generators"
description: "Learn how the JMeter HTTP Simple Table Server shares unique CSV test data across distributed load generators, with READ, ADD, SAVE examples and a tested JMX."
pubDate: 2026-12-07T12:00:00Z
author: "NaveenKumar Namachivayam"
image: "../../assets/blog/jmeter-http-simple-table-server-share-test-data.png"
imageAlt: "Abstract glassmorphic data tables flowing from one central node to several load generators"
tags: ["JMeter", "JMeter Plugins", "HTTP Simple Table Server", "Test Data Management", "Distributed Load Testing", "Performance Testing"]
featured: false
draft: false
---

# JMeter HTTP Simple Table Server: Share Unique Test Data Across Load Generators

In this blog post, we will see how the JMeter HTTP Simple Table Server (STS) solves one of the most
annoying problems in distributed load testing: making sure every virtual user on every load
generator gets a unique row of test data. We will install the plugin, start the server, walk through
the commands you actually need, and run a tested two-injector example where 20 logins are consumed
by 10 threads across two machines without a single duplicate.

If you have ever copied the same `users.csv` to three load generators and then watched the
application reject half of the logins because the same account was used twice, this plugin is for
you.

## 1. The problem with CSV Data Set Config in distributed tests

The official plugin documentation states the problem clearly: scripts are sent to the JMeter
injectors over RMI, results come back to the controller, but dataset and CSV files are not
transferred from the controller to the injectors. Each injector reads its own local copy.

That means CSV Data Set Config has no idea that another machine is reading the same file. With
"Sharing mode: All threads", rows are unique within one JVM, not across JVMs.

I reproduced this on my VM with JMeter 5.6.3. I created a `logins.csv` file with 20 rows
(`user01;Pass@1` to `user20;Pass@20`), copied it to two injectors, and ran 5 threads x 4 loops on
each injector against a small mock login API that returns HTTP 409 when an account is reused.

| Approach                         | Injectors | Login requests | Unique usernames | HTTP 200 | HTTP 409 |
| -------------------------------- | --------- | -------------- | ---------------- | -------- | -------- |
| CSV Data Set Config (local copy) | 2         | 40             | 20               | 20       | 20       |
| HTTP Simple Table Server         | 2         | 20             | 20               | 20       | 0        |

Half of the CSV-based requests were wasted on duplicate accounts. You can split the file manually
(`users-1.csv`, `users-2.csv`), but that breaks the moment you add a third injector or change the
thread count. The STS approach keeps one source of truth.

## 2. What is the JMeter HTTP Simple Table Server?

The [HTTP Simple Table Server](/plugin/jpgc-sts/) is a jp@gc plugin from jmeter-plugins.org. In the
words of the [official documentation](https://jmeter-plugins.org/wiki/HttpSimpleTableServer/), "the
main idea is to use a tiny http server in JMeter Plugins to manage the dataset files with simple
commands to get / find / add rows of data in files."

Here is how it fits into a distributed setup:

- The STS runs on one host, usually the JMeter controller, on port 9191 by default.
- It loads CSV or text files from a dataset directory into in-memory linked lists, one line per
  element.
- Every injector calls the STS with plain HTTP Request samplers to read, add, or find rows.
- Calls are synchronized and executed one by one, so two injectors can never receive the same row
  when you read with `KEEP=FALSE`.
- At the end of the test, a tearDown thread group can ask the STS to save a list back to disk.

Some quick facts from the plugin metadata on PerfAtlas:

| Item               | Value                                                              |
| ------------------ | ------------------------------------------------------------------ |
| Plugin ID          | `jpgc-sts`                                                         |
| Latest version     | 5.0 (adds `READMULTI`)                                             |
| Earlier milestones | 4.0 adds `FIND`; 3.1 adds `CONFIG`, daemon mode, startup file load |
| Maven artifact     | `kg.apc:jmeter-plugins-table-server:5.0`                           |
| Server class       | `org.jmeterplugins.protocol.http.control.HttpSimpleTableServer`    |
| GUI element        | `jp@gc - HTTP Simple Table Server` under Non-Test Elements         |

If you are still deciding which plugins to use for a multi-injector setup, my earlier post on
[JMeter plugins for distributed load testing](/blog/jmeter-plugins-for-distributed-load-testing/)
gives the bigger picture. This post goes deep on STS only.

## 3. Install the HTTP Simple Table Server plugin

The easiest path is the JMeter Plugins Manager: open **Options > Plugins Manager**, search for "HTTP
Simple Table Server", install, and restart JMeter. For CI images or remote injectors, install it
from the command line with the plugin ID:

```bash
cd $JMETER_HOME/bin
./PluginsManagerCMD.sh install jpgc-sts
```

If you bake load generator images, my
[PluginsManagerCMD and Docker guide](/blog/jmeter-plugin-install-automation-pluginsmanagercmd-docker/)
shows how to pin plugin versions in a Dockerfile.

For my test, I installed the JARs manually, which is also handy in locked-down environments:

```text
$JMETER_HOME/lib/ext/jmeter-plugins-table-server-5.0.jar
$JMETER_HOME/lib/jmeter-plugins-cmn-jmeter-0.7.jar
```

The plugin also ships helper scripts in `$JMETER_HOME/bin`: `simple-table-server.sh`,
`simple-table-server.cmd`, and `simple-table-server.groovy`. We will use them in the next section.

After restarting JMeter, right-click the Test Plan and go to **Add > Non-Test Elements**. You should
see `jp@gc - HTTP Simple Table Server` next to HTTP Mirror Server and the HTTP(S) Test Script
Recorder.

![JMeter 5.6.3 Add menu showing Non-Test Elements with jp@gc - HTTP Simple Table Server](../../assets/blog/jmeter-http-simple-table-server-share-test-data/jmeter-http-simple-table-server-add-menu.png)

## 4. Configure and start the server

STS reads its settings from `jmeter.properties` or `user.properties`. These are the properties
documented by the plugin. I put my dataset in a dedicated folder instead of `JMETER_HOME/bin`, which
is the default:

```properties
jmeterPlugin.sts.port=9191
jmeterPlugin.sts.addTimestamp=true
jmeterPlugin.sts.datasetDirectory=/opt/jmeter/dataset
jmeterPlugin.sts.loadAndRunOnStartup=false
jmeterPlugin.sts.daemon=false
jmeterPlugin.sts.charsetEncodingHttpResponse=UTF-8
jmeterPlugin.sts.charsetEncodingReadFile=UTF-8
jmeterPlugin.sts.charsetEncodingWriteFile=UTF-8
# Optional: load files as soon as the server starts
jmeterPlugin.sts.initFileAtStartup=logins.csv
jmeterPlugin.sts.initFileAtStartupRegex=false
```

Use `/` in Windows paths (`D:/jmeter/dataset`), not `\`. The docs call this out explicitly.

There are three ways to start STS. Pick the one that matches how you run tests.

| Start method                   | When I use it                       | How                                           |
| ------------------------------ | ----------------------------------- | --------------------------------------------- |
| JMeter GUI element             | Script debugging on my laptop       | Add the element, set the port, click Start    |
| `simple-table-server.sh`       | Dedicated data host or CI container | Run the script with `-D` overrides            |
| JMeter CLI startup with Groovy | Controller starts STS with the test | `jsr223.init.file=simple-table-server.groovy` |

In the GUI, the element has only three settings: port, dataset directory, and the timestamp
checkbox. Click **Start** and the server listens immediately.

![HTTP Simple Table Server element in JMeter with port 9191, dataset directory, and timestamp enabled](../../assets/blog/jmeter-http-simple-table-server-share-test-data/jmeter-http-simple-table-server-config.png)

For the distributed run, I started a standalone STS on the controller host. Setting `daemon=true`
stops the script from waiting for the Enter key, so it works with `nohup` or inside a container:

```bash
cd $JMETER_HOME/bin
nohup ./simple-table-server.sh \
  -DjmeterPlugin.sts.port=9191 \
  -DjmeterPlugin.sts.datasetDirectory=/opt/jmeter/dataset \
  -DjmeterPlugin.sts.initFileAtStartup=logins.csv \
  -DjmeterPlugin.sts.daemon=true > sts.log 2>&1 &
```

If you prefer STS to start inside a non-GUI JMeter run, set these properties and JMeter will run the
bundled Groovy startup script:

```properties
jmeterPlugin.sts.loadAndRunOnStartup=true
jmeterPlugin.sts.port=9191
jsr223.init.file=simple-table-server.groovy
```

One gotcha I hit: the startup script runs asynchronously, so the first sampler in my setUp thread
group got "connection refused". I added a While Controller that polls `/sts/CONFIG` every 500 ms
until the response title is `OK`. You can confirm the server is up with curl as well:

```bash
curl -s http://localhost:9191/sts/CONFIG
# <html><title>OK</title>
# <body>
# jmeterPlugin.sts.loadAndRunOnStartup=false<br />startFromCli=false<br />
# jmeterPlugin.sts.port=9191<br />
# jmeterPlugin.sts.datasetDirectory=/opt/jmeter/dataset<br />
```

## 5. HTTP Simple Table Server commands you will actually use

Every command is a GET (and for `ADD` and `FIND`, also POST) to `http://host:9191/sts/<COMMAND>`.
Responses are tiny HTML documents with `<title>OK</title>` or `<title>KO</title>`, which makes them
easy to assert on. Opening `http://host:9191/sts/` shows the built-in help page.

| Command     | Key parameters                                      | What it returns                      |
| ----------- | --------------------------------------------------- | ------------------------------------ |
| `INITFILE`  | `FILENAME`                                          | Number of lines loaded               |
| `READ`      | `FILENAME`, `READ_MODE=FIRST/LAST/RANDOM`, `KEEP`   | One line                             |
| `READMULTI` | `FILENAME`, `NB_LINES`, `READ_MODE`, `KEEP`         | Several lines separated by `<br />`  |
| `ADD`       | `FILENAME`, `LINE`, `ADD_MODE=FIRST/LAST`, `UNIQUE` | Empty body, or KO if duplicate       |
| `FIND`      | `FILENAME`, `LINE`, `FIND_MODE`, `KEEP`             | First matching line, or KO           |
| `LENGTH`    | `FILENAME`                                          | Remaining lines                      |
| `STATUS`    | none                                                | Every loaded list with its row count |
| `SAVE`      | `FILENAME`, optional `ADD_TIMESTAMP`                | Number of lines written              |
| `RESET`     | `FILENAME`                                          | Always OK                            |
| `STOP`      | none                                                | Shuts the server down                |

The `KEEP` flag is the important one:

- `KEEP=FALSE` removes the row after reading. Use it for one-time data such as accounts that can
  only log in once, coupons, or order IDs that must not be reused.
- `KEEP=TRUE` moves the row to the end of the list. Use it when you want round-robin reuse across
  all injectors.

Here is what the responses look like from my VM:

```bash
curl -s "http://localhost:9191/sts/INITFILE?FILENAME=logins.csv"
# <html><title>OK</title><body>20</body></html>

curl -s "http://localhost:9191/sts/READ?READ_MODE=FIRST&KEEP=FALSE&FILENAME=logins.csv"
# <html><title>OK</title><body>user01;Pass@1</body></html>

# After all 20 rows are consumed
curl -s "http://localhost:9191/sts/READ?READ_MODE=FIRST&KEEP=FALSE&FILENAME=logins.csv"
# <html><title>KO</title><body>Error : No more line !</body></html>

curl -s "http://localhost:9191/sts/ADD?FILENAME=used_logins.csv&LINE=user01&UNIQUE=TRUE"
# <html><title>KO</title><body>Error : ENTRY already exists !</body></html>
```

That `No more line !` response matters. If you size the dataset at 20 rows but run 30 iterations,
the last 10 reads fail. Add a Response Assertion on `<title>OK</title>` so you see it as an error
instead of sending empty credentials to your application.

## 6. Build the test plan: setUp, main thread group, tearDown

The plugin docs recommend a simple pattern: initialize in a setUp thread group, read on every
iteration, and save in a tearDown thread group. My plan looked like this:

```text
STS unique logins demo
├── STS settings (User Defined Variables)
│     STS_HOST = ${__P(sts.host,localhost)}
│     STS_PORT = ${__P(jmeterPlugin.sts.port,9191)}
├── setUp - Load dataset into STS
│     While: poll /sts/CONFIG until OK
│     If ${__P(sts.init,true)}: GET /sts/INITFILE?FILENAME=logins.csv
├── Users - consume unique logins (${__P(threads,5)} threads, ${__P(loops,4)} loops)
│     GET  /sts/READ?READ_MODE=FIRST&KEEP=FALSE&FILENAME=logins.csv
│          Response Assertion: <title>OK</title>
│          Regular Expression Extractor: CRED
│     POST /login  username=${CRED_g1}  password=${CRED_g2}
│     GET  /sts/ADD?FILENAME=used_logins.csv&LINE=${CRED_g1}&ADD_MODE=LAST&UNIQUE=TRUE
└── tearDown - Save and report
      GET /sts/STATUS
      GET /sts/SAVE?FILENAME=used_logins.csv
```

The `sts.init` property matters in distributed mode. Only one process should call `INITFILE`,
otherwise every injector reloads the list and you get duplicates again. Because my standalone server
already loaded `logins.csv` at startup, I passed `-Jsts.init=false` to both injectors.

The Regular Expression Extractor splits the semicolon-separated row into two groups:

```xml
<RegexExtractor guiclass="RegexExtractorGui" testclass="RegexExtractor"
                testname="Extract username and password">
  <stringProp name="RegexExtractor.useHeaders">false</stringProp>
  <stringProp name="RegexExtractor.refname">CRED</stringProp>
  <stringProp name="RegexExtractor.regex">&lt;body&gt;([^;]+);([^&lt;]+)&lt;/body&gt;</stringProp>
  <stringProp name="RegexExtractor.template">$1$$2$</stringProp>
  <stringProp name="RegexExtractor.default">NOT_FOUND</stringProp>
  <stringProp name="RegexExtractor.match_number">1</stringProp>
</RegexExtractor>
```

That gives `${CRED_g1}` for the username and `${CRED_g2}` for the password. For files with more than
two columns, the official docs show a JSR223 PostProcessor that uses
`StringUtils.substringBetween(prev.getResponseDataAsString(), "<body>", "</body>")` and then splits
on `;` into as many variables as you need.

The `ADD` call with `UNIQUE=TRUE` is optional, but I like it. It builds a second list of accounts
that were actually used, and the tearDown `SAVE` writes it to disk as
`20261207T12h38m55s.used_logins.csv` because `addTimestamp` is enabled. That file is evidence you
can attach to the test report.

Running the plan once in the GUI, every READ, POST, and ADD sampler was green:

![View Results Tree in JMeter showing STS READ login (KEEP=FALSE), POST /login, and STS ADD used login samplers all passing](../../assets/blog/jmeter-http-simple-table-server-share-test-data/jmeter-http-simple-table-server-results-tree.png)

## 7. Run it across two load generators

With STS running on the controller host, I started two non-GUI injectors with the same JMX. Each
injector ran 5 threads x 2 loops, so the test needed exactly 20 rows:

```bash
# Injector 1
jmeter -n -t sts-unique-logins.jmx \
  -Jsts.host=controller.internal -Jsts.init=false \
  -Jthreads=5 -Jloops=2 -l inj1/sts1.jtl

# Injector 2
jmeter -n -t sts-unique-logins.jmx \
  -Jsts.host=controller.internal -Jsts.init=false \
  -Jthreads=5 -Jloops=2 -l inj2/sts2.jtl
```

The same approach works when you start the injectors with `jmeter -n -t plan.jmx -R host1,host2`
from a controller. Just make sure `sts.host` resolves to the STS machine from every injector, and
open port 9191 in the firewall or security group.

Results from the two JTL files:

| Sampler                     | Injector 1 | Injector 2 | Response code |
| --------------------------- | ---------- | ---------- | ------------- |
| STS READ login (KEEP=FALSE) | 10         | 10         | 200           |
| POST /login                 | 10         | 10         | 200           |
| STS ADD used login          | 10         | 10         | 200           |

The mock API logged 20 logins, 20 unique usernames, and 0 duplicates. A final `STATUS` call
confirmed the lists were in the expected state:

```bash
curl -s http://localhost:9191/sts/STATUS
# <html><title>OK</title>
# <body>
# used_logins.csv = 20<br />
# logins.csv = 0<br />
# </body></html>
```

## 8. Practical tips and limits

A few things I learned while running this:

- **STS is a shared dependency.** Every iteration makes at least one extra HTTP call. On my VM each
  `READ` took between 1 and 42 ms, but over a WAN link that latency adds up. Keep STS close to the
  injectors.
- **Exclude STS samplers from reports.** Prefix them with `STS` as I did, then filter them out in
  your listeners or JTL post-processing so they do not pollute application response times.
- **Use `READMULTI` for batch data.** If one iteration needs 5 product IDs, one `READMULTI` call
  with `NB_LINES=5` is cheaper than 5 `READ` calls.
- **Size the dataset first.** Rows needed = threads x loops x rows per iteration. For 50 threads x
  100 loops with one row each, you need 5,000 rows when `KEEP=FALSE`.
- **Protect the endpoint.** STS has no authentication. Bind it to a private network only. The plugin
  does reject filenames containing `\`, `/`, `:`, or `..`, so it cannot read files outside the
  dataset directory.
- **Stop daemon mode explicitly.** With `daemon=true`, call `/sts/STOP` or kill the process when the
  test is done.

If you only need random rows inside one JVM, STS is overkill. A local data element such as the
[Random CSV Data Set Config plugin](/blog/jmeter-random-csv-data-set-config-plugin-guide/) is
simpler and has no network overhead.

## Conclusion

The JMeter HTTP Simple Table Server turns your test data into a small shared service. Load it once,
read rows with `KEEP=FALSE`, and every thread on every injector gets its own row, with no file
splitting and no duplicate logins. In my two-injector test, the same 20-row file went from 20
duplicate HTTP 409 responses with CSV Data Set Config to 0 duplicates with STS.

My takeaway: as soon as your test uses more than one load generator and your data must be unique,
put the CSV behind STS, assert on `<title>OK</title>`, and save the consumed rows in tearDown.
