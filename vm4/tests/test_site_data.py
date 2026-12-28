"""The website's saved data matches the recorded run and the reports."""
import json
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import site_data

ROOT = site_data.ROOT
SCORES = pd.read_parquet(ROOT / "vm4/dashboard/recorded/scores.parquet")
STATUS = json.loads((ROOT / "vm4/dashboard/recorded/status.json").read_text())


def test_saved_files_are_up_to_date():
    assert json.loads((ROOT / "site/data/run.json").read_text()) == site_data.run(SCORES, STATUS, "recorded")
    assert json.loads((ROOT / "site/data/facts.json").read_text()) == site_data.facts()


def test_every_payment_is_there_with_its_own_values():
    data = {p["id"]: p for p in site_data.run(SCORES, STATUS, "recorded")["payments"]}
    assert len(data) == len(SCORES)
    for r in SCORES.itertuples():
        p = data[r.transaction_id]
        assert (site_data.DECISIONS[p["d"]], p["from"], p["amount"]) == (r.final_decision, str(r.source_account), round(r.amount, 2))
        assert pd.Timestamp(p["t"], unit="ms") == r.event_timestamp
        assert ("why" in p) == (r.final_decision != "APPROVE" or r.transaction_id.startswith("SIM-"))


def test_no_failure_test_changed_a_result():
    tests = site_data.facts()["failures"]
    assert len(tests) == 7
    assert all(t["wrong"] == 0 and t["rows"] == 5000 for t in tests.values())
    assert tests["driver"]["pause"] == 58 and "driver" in tests["driver"]["what"]
    assert "NameNode" in tests["namenode"]["what"] and "broker" in tests["broker"]["what"]


def test_an_empty_run_is_valid():
    assert site_data.run(pd.DataFrame(), {}, "live")["payments"] == []
