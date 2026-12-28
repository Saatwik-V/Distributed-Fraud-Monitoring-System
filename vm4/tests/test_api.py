"""The site's server: live data, launches, and nothing else."""
import http.client
import json
import os
import shutil
import sys
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import api

RECORDED = api.ROOT / "vm4/dashboard/recorded"


def publish(folder: Path, name: str, rows: int, age=0):
    """About that many payments, but always whole batches, because that is how the Spark job publishes them."""
    version = folder / name
    version.mkdir(parents=True)
    scores = pd.read_parquet(RECORDED / "scores.parquet").sort_values("scored_at")
    scores = scores[scores.scored_at <= scores.scored_at.iloc[rows - 1]]
    scores.to_parquet(version / "scores.parquet")
    status = json.loads((RECORDED / "status.json").read_text())
    status["updated_at"] = (datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(seconds=age)).isoformat()
    (version / "status.json").write_text(json.dumps(status))
    link = folder / ".next"
    os.symlink(name, link)
    os.replace(link, folder / "current")
    return len(scores)


@pytest.fixture(autouse=True)
def no_waiting(monkeypatch):
    """Replies are shared for a second. These tests publish faster than that, so each one is made anew."""
    monkeypatch.setattr(api.Answers, "get", lambda self, after, get=api.Answers.get: (self.forget(), get(self, after))[1])


@pytest.fixture
def site(tmp_path):
    sent = []
    launcher = api.Launcher(lambda events: sent.extend(events) or True, sleep=lambda s: None)
    server = api.Server(("127.0.0.1", 0), api.handler(api.Live(str(tmp_path)), launcher, api.load_site(api.ROOT / "site")))
    threading.Thread(target=server.serve_forever, args=(.01,), daemon=True).start()

    def ask(path, method="GET", **headers):
        c = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=10)
        c.request(method, path, headers=headers)
        r = c.getresponse()
        body = r.read()
        return r.status, json.loads(body) if "json" in r.headers["Content-Type"] and "gzip" not in str(r.headers.get("Content-Encoding")) else body

    yield ask, tmp_path, sent
    server.shutdown()


def test_nothing_published_yet_is_not_an_error_page(site):
    ask, _, _ = site
    assert ask("/api/run")[0] == 503 and ask("/api/health") == (200, {"ok": True})


def test_live_data_then_only_what_is_new(site):
    ask, folder, _ = site
    count = publish(folder, "v-1", 1000)
    code, first = ask("/api/run")
    assert code == 200 and first["kind"] == "live" and len(first["payments"]) == count >= 1000
    assert ask(f"/api/run?after={first['cursor']}")[1]["payments"] == []
    publish(folder, "v-2", 1200)
    new = ask(f"/api/run?after={first['cursor']}")[1]["payments"]
    everything = {p["id"] for p in ask("/api/run")[1]["payments"]}
    assert new and {p["id"] for p in first["payments"]} | {p["id"] for p in new} == everything
    assert not {p["id"] for p in first["payments"]} & {p["id"] for p in new}


def test_old_data_is_never_called_live(site):
    ask, folder, _ = site
    publish(folder, "v-1", 50, age=300)
    assert ask("/api/run")[1]["kind"] == "delayed"


def test_a_broken_version_keeps_the_last_good_one(site):
    ask, folder, _ = site
    count = publish(folder, "v-1", 50)
    ask("/api/run")
    publish(folder, "v-2", 60)
    (folder / "v-2/status.json").write_text("{")
    assert len(ask("/api/run")[1]["payments"]) == count
    shutil.rmtree(folder / "v-2")
    assert ask("/api/run")[0] == 200


def test_launch_sends_the_fixed_story_once(site):
    ask, folder, sent = site
    code, reply = ask("/api/launch/burst", "POST")
    assert code == 202 and reply["current"]["name"] == "burst" and 0 < reply["wait"] <= 120
    code, reply = ask("/api/launch/ring", "POST")
    assert code == 429 and reply["current"]["name"] == "burst"
    publish(folder, "v-1", 50)
    assert ask("/api/run")[1]["launch"]["current"]["id"] == reply["current"]["id"]
    assert len(sent) == 8 and all(e["transaction_id"].startswith("SIM-burst-") for e in sent)


@pytest.mark.parametrize("path", ["/api/launch/other", "/api/launch/", "/launch/ring", "/", "/api/launch/ring/../x"])
def test_unknown_launches_are_refused(site, path):
    ask, _, sent = site
    assert ask(path, "POST")[0] == 404 and not sent


@pytest.mark.parametrize("path", ["/../vm4/api.py", "/%2e%2e/README.md", "//etc/passwd", "/data", "/.git/config", "/api/run2"])
def test_only_the_site_can_be_read(site, path):
    assert site[0](path)[0] == 404


def test_site_uses_its_own_server_for_live_data(site):
    page = site[0]("/")[1].decode()
    assert 'name="live" content=""' in page and "Fraud hides in the flood." in page
    assert site[0]("/js/main.js")[0] == site[0]("/fonts/mona-latin.woff2")[0] == site[0]("/data/run.json")[0] == 200


@pytest.mark.parametrize("after", ["abc", "-5", "9" * 40, "1e9", "²"])
def test_strange_cursors_are_ignored(site, after):
    ask, folder, _ = site
    count = publish(folder, "v-1", 20)
    from urllib.parse import quote
    assert len(ask("/api/run?after=" + quote(after))[1]["payments"]) == count


def test_a_crowd_is_answered_from_one_copy(tmp_path):
    publish(tmp_path, "v-1", 2000)
    live, made = api.Live(str(tmp_path)), []
    answer = live.answer
    live.answer = lambda *a: made.append(1) or answer(*a)
    answers = api.Answers(live, None)
    get = api.Answers.get.__defaults__[0]  # the real one, without this file's shortcut
    crowd = [threading.Thread(target=get, args=(answers, 0)) for _ in range(40)]
    [t.start() for t in crowd]
    [t.join() for t in crowd]
    assert len(made) <= 2 and get(answers, 0)[0].startswith(b"{")
