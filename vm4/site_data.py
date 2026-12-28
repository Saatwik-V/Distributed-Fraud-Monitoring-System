"""Turns the pipeline's latest files into the JSON the website reads.

Run it to refresh the recorded data that ships with the site: python3 vm4/site_data.py
"""
import json
import re
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
DECISIONS = ["APPROVE", "REVIEW", "BLOCK"]
DEMO = "SIM-"


def _details(row) -> dict:
    """What the Why panel shows about the sending account."""
    f = json.loads(row.features)
    known = bool(f.get("has_profile"))
    return {
        "usual": round(row.amount / f["amount_ratio"], 2) if known and f.get("amount_ratio") else None,
        "in2m": int(f.get("cnt_2m", 0)), "in15m": int(f.get("cnt_15m", 0)), "sum15m": round(f.get("sum_15m", 0), 2),
        "newDevice": bool(f.get("is_new_device")) if known else None,
        "newCity": bool(f.get("is_new_city")) if known else None,
        "group": int(max(f.get("src_component_size", 0), f.get("dst_component_size", 0))),
    }


def run(scores: pd.DataFrame, status: dict, kind: str) -> dict:
    """One snapshot: every payment, and details for the ones that were stopped or launched as a demo."""
    payments = []
    if len(scores):
        for r in scores.sort_values(["event_timestamp", "transaction_id"]).itertuples():
            stopped, demo = r.final_decision != "APPROVE", r.transaction_id.startswith(DEMO)
            p = {"id": r.transaction_id, "t": int(r.event_timestamp.value // 10**6 if r.event_timestamp.unit == "ns"
                                                  else r.event_timestamp.timestamp() * 1000),
                 "from": str(r.source_account), "to": str(r.destination_account), "amount": round(r.amount, 2),
                 "d": DECISIONS.index(r.final_decision), "s": [round(float(x), 3) for x in
                                                               (r.ml_score, r.graph_score, r.final_score)]}
            if stopped or demo:
                p |= {"why": json.loads(r.reasons), "took": round((r.scored_at - r.kafka_ts).total_seconds(), 1),
                      "about": _details(r)}
            payments.append(p)
    keep = ("updated_at", "latency_p50", "latency_p95", "batch_p50", "batch_p95", "executors", "rejected", "late_dropped",
            "model_version")
    return {"kind": kind, "status": {k: status[k] for k in keep if k in status}, "batches": status.get("batches", []),
            "payments": payments}


def facts() -> dict:
    """Measured results, read from the saved reports so the site cannot drift from them."""
    results = json.loads((ROOT / "evidence/v2_results/results.json").read_text())
    report = (ROOT / "evidence/v2_failures/README.md").read_text()
    tests = {}
    for what, happened, pause, *wrong in re.findall(
            r"^\| ([^|]+) \| ([^|]+) \| (\d+) s \| (\d+) \| (\d+) \| (\d+) \|$", report, re.M):
        tests[what] = {"what": what, "happened": happened, "pause": int(pause), "wrong": sum(map(int, wrong))}
    names = ("worker", "driver", "master", "broker", "datanode", "namenode", "duplicates")
    if len(tests) != len(names):
        raise ValueError(f"expected {len(names)} failure tests in the report, found {len(tests)}")
    out = dict(zip(names, tests.values()))
    for name, test in out.items():
        saved = json.loads((ROOT / f"evidence/v2_failures/{name}.json").read_text())
        test["rows"] = saved["rows"]
        if not saved["same"]:
            test["wrong"] = max(test["wrong"], 1)
    return {"results": results, "failures": out}


def main():
    source, target = ROOT / "vm4/dashboard/recorded", ROOT / "site/data"
    target.mkdir(parents=True, exist_ok=True)
    data = run(pd.read_parquet(source / "scores.parquet"), json.loads((source / "status.json").read_text()), "recorded")
    for name, content in (("run", data), ("facts", facts())):
        (target / f"{name}.json").write_text(json.dumps(content, ensure_ascii=False, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
