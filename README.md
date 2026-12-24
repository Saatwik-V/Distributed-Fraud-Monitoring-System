<picture>
  <source media="(max-width: 640px)" srcset="docs/assets/banner-phone.svg">
  <img src="docs/assets/banner.svg" width="100%" alt="Fraud Monitor: near real-time payment fraud detection on Kafka, Spark and Iceberg">
</picture>

<p align="center">
<br>
<b>Team project</b> (this is a fork) &nbsp;·&nbsp; <b>My part:</b> the Kafka ingestion layer &nbsp;·&nbsp; <a href="#we-tried-to-break-it">Results</a> &nbsp;·&nbsp; <a href="#try-the-dashboard">Try the dashboard</a> &nbsp;·&nbsp; <a href="docs/GUIDE.md">Technical guide</a>
</p>

## Watch the walkthrough

https://github.com/user-attachments/assets/087fe891-38d8-406d-9686-78a82216ec0a

<sub>About 80 seconds: the problem, the approach, how the pipeline fits together, then real proof. The last part is the FraudWatch dashboard running in demo mode on the verified ground-truth results.</sub>

## What it does

Payments stream in and each one gets a verdict: **approve**, **review** or **block**. Every alert carries a plain-English reason. The pipeline runs across several machines and writes its decisions to Iceberg tables on HDFS, so they can be queried and checked later.

<table>
  <tr>
    <td width="33%" valign="top"><h3>Four warning signs</h3>One large payment, a rapid burst, a large total, or repeated transfers to the same account.</td>
    <td width="33%" valign="top"><h3>A clear verdict</h3>No signs means approve. One means review. Two or more means block.</td>
    <td width="33%" valign="top"><h3>Checked, not assumed</h3>A separate verifier compares every decision with a supplied answer key.</td>
  </tr>
</table>

## How it works

<picture>
  <source media="(max-width: 640px)" srcset="docs/assets/flow-phone.svg">
  <img src="docs/assets/flow.svg" width="100%" alt="Producer to Kafka to Spark Structured Streaming to Iceberg on HDFS, then the dashboard and verifier">
</picture>

Rules run on event time, so a payment is judged by when it happened, not when it arrived. Payments up to one minute late still land in the right window.

## My part: getting the payments in

I built the ingestion layer on the first machine. The broker and producer decide what Spark sees, so they had to be strict.

- **Kafka broker** in KRaft mode, one partition per run so the stream keeps file order
- **Producer** with `acks=all`. It never sorts the data, and it refuses a topic that is missing or not empty
- **Late-data modes** that hold chosen payments back for under or over a minute, so the watermark can be tested
- **Topic verifier** that compares what reached Kafka with the source CSV, plus an arrival log and summary for every run

Details and commands: [`vm1/README.md`](vm1/README.md).

## We tried to break it

| What we did | What happened |
|---|---|
| Normal run | **1,990 decisions and 129 alerts, 0 mismatches** against the answer key |
| Killed an executor mid-run | Spark replaced it, results still matched |
| Killed the master and driver | Resumed from the same checkpoint after a manual restart, results still matched |
| Sent data under 1 minute late | Accepted, no decision changed |
| Sent data over 1 minute late | 7 late rows (0.35%) left out, as designed |

Our first end-to-end attempt failed on a timezone bug that put alert windows 5 h 30 min early. The verifier caught it. The input has 2,000 rows but 1,990 unique transaction ids. Batches took 20 to 48 s against a 10 s trigger, because each batch re-evaluates all stored decisions. Logs, reports and screenshots are in [`evidence/`](evidence/README.md).

## Try the dashboard

The dashboard starts in demo mode and needs no cluster:

```bash
git clone https://github.com/Saatwik-V/Distributed-Fraud-Monitoring-System.git
cd Distributed-Fraud-Monitoring-System
pip install -r requirements.txt
streamlit run vm4/dashboard/app.py
```

Live mode needs populated Iceberg tables and a Spark SQL Thrift server. The full cluster setup, table layouts and run order are in the [technical guide](docs/GUIDE.md).

<details>
<summary><b>The exact rules</b></summary>

<br>

| Rule | Fires when |
|---|---|
| R1 | One INR payment of 50,000 or more |
| R2 | 5 or more payments from one account in a 2-minute window |
| R3 | 2 or more INR payments from one account totalling over 600,000 in the window |
| R4 | 3 or more payments from one account to the same destination in the window |
| R5 | The score is the number of R1 to R4 rules that fired: 2 or more blocks, 1 sends to review, 0 approves |

Windows are 2 minutes long and slide every 30 seconds. The watermark is 1 minute, and repeated transaction ids are processed once.

</details>

<details>
<summary><b>Stack and layout</b></summary>

<br>

Kafka 3.9 (KRaft), PySpark Structured Streaming, Apache Iceberg on HDFS, Streamlit.

| Folder | What is in it |
|---|---|
| `vm1/` | Kafka broker setup, producer and topic verifier (my part) |
| `vm2/` | Spark master and driver, the streaming job and the rules |
| `vm3/` | HDFS, Iceberg catalog and the ground-truth verifier |
| `vm4/` | Streamlit dashboard |
| `evidence/` | Reports, logs and screenshots for all runs |

</details>

<sub>Academic project at PES University. The logical machine roles can share a physical machine during development.</sub>
