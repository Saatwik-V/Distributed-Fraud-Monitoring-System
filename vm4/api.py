#!/usr/bin/env python3
"""Serves the website, its live data, and the launch buttons, from the files the Spark job publishes.

  GET  /                      the website
  GET  /api/run?after=<ms>    the last two hours, or only payments decided after that moment
  POST /api/launch/<story>    starts one of the fixed fraud stories. Nothing a visitor types reaches Kafka
  GET  /api/health            200 while this server runs

The published copy of the site may live on another address, so any page may read the data. It holds only made-up payments.
"""
import gzip
import json
import logging
import mimetypes
import os
import sys
import threading
import time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "vm1"), str(ROOT / "vm4")]
import site_data  # noqa: E402
from scenarios import SCENARIOS, Launcher  # noqa: E402

STALE_SECONDS = 60
TEXT = (".html", ".css", ".js", ".json")
log = logging.getLogger("site")


class Live:
    """The newest published snapshot, read once per version however many visitors ask."""

    def __init__(self, folder: str):
        self.folder, self.lock, self.version, self.data = Path(folder), threading.Lock(), None, None

    def read(self) -> dict | None:
        with self.lock:
            for _ in range(3):  # a version can be replaced between finding it and reading it
                version = os.path.realpath(self.folder / "current")
                if version == self.version:
                    break
                try:
                    status = json.loads((Path(version) / "status.json").read_text())
                    self.data = site_data.run(pd.read_parquet(Path(version) / "scores.parquet"), status, "live")
                    self.version = version
                    break
                except (OSError, ValueError, KeyError) as error:
                    log.warning("snapshot not readable: %r", error)
            return self.data

    def answer(self, after: int, launcher) -> dict | None:
        data = self.read()
        if data is None:
            return None
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        age = max(0.0, (now - datetime.fromisoformat(data["status"]["updated_at"])).total_seconds())
        rows = data["payments"]
        out = {**data, "kind": "live" if age <= STALE_SECONDS else "delayed", "age": round(age, 1),
               "cursor": max((p["at"] for p in rows), default=0), "oldest": rows[0]["t"] if rows else 0,
               "payments": [p for p in rows if p["at"] > after] if after else rows}
        if launcher:
            out["launch"] = {"wait": launcher.wait_seconds(), "current": launcher.current}
        return out


class Answers:
    """The encoded reply, shared by everyone who asks the same thing within a second."""

    def __init__(self, live: Live, launcher):
        self.live, self.launcher, self.lock, self.made, self.at = live, launcher, threading.Lock(), {}, 0.0

    def get(self, after: int) -> tuple | None:
        with self.lock:
            if time.monotonic() - self.at > 1 or len(self.made) > 50:
                self.made, self.at = {}, time.monotonic()
            if after not in self.made:
                data = self.live.answer(after, self.launcher)
                body = data and json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode()
                self.made[after] = body and (body, gzip.compress(body, 5))
            return self.made[after]

    def forget(self):
        with self.lock:
            self.at = 0.0


class Server(ThreadingHTTPServer):
    daemon_threads, request_queue_size = True, 256


def load_site(folder: Path) -> dict:
    """Every file of the site, in memory. Only these paths exist, so no request can reach another file."""
    files = {}
    for path in folder.rglob("*"):
        if path.is_file() and not any(part.startswith(".") for part in path.relative_to(folder).parts):
            body = path.read_bytes()
            if path.name == "index.html":  # here the data comes from this same server
                body = body.replace(b'name="live" content="' + _between(body, b'name="live" content="'), b'name="live" content="')
            kind = "text/javascript" if path.suffix == ".js" else mimetypes.guess_type(path.name)[0] or "font/woff2"
            files["/" + path.relative_to(folder).as_posix()] = (kind, body, None if kind.startswith("font") else gzip.compress(body, 6))
    files["/"] = files["/index.html"]
    return files


def _between(body: bytes, start: bytes) -> bytes:
    rest = body.split(start, 1)
    return rest[1].split(b'"', 1)[0] if len(rest) == 2 else b""


def handler(live: Live | None, launcher, files: dict):
    answers = Answers(live, launcher) if live else None

    class Handler(BaseHTTPRequestHandler):
        timeout, server_version, sys_version = 15, "site", ""

        def reply(self, code: int, kind: str, body: bytes, zipped: bytes | None = None, cache="no-store"):
            packed = zipped is not None and "gzip" in self.headers.get("Accept-Encoding", "")
            body = zipped if packed else body
            self.send_response(code)
            self.send_header("Content-Type", kind + ("; charset=utf-8" if kind.startswith(("text", "application")) else ""))
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", cache)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("X-Content-Type-Options", "nosniff")
            if packed:
                self.send_header("Content-Encoding", "gzip")
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(body)

        def json(self, code: int, value):
            self.reply(code, "application/json", json.dumps(value, ensure_ascii=False, allow_nan=False).encode())

        def do_GET(self):
            url = urlsplit(self.path)
            if url.path == "/api/health":
                return self.json(200, {"ok": True})
            if url.path == "/api/run":
                after = parse_qs(url.query).get("after", ["0"])[0]
                ready = answers.get(int(after) if after.isdecimal() and len(after) < 16 else 0) if live else None
                return self.reply(200, "application/json", *ready) if ready else self.json(503, {"error": "The live system has not published anything yet."})
            if url.path in files:
                return self.reply(200, *files[url.path], cache="no-cache")
            self.json(404, {"error": "Not found."})

        do_HEAD = do_GET

        def do_POST(self):
            self.close_connection = True  # any body is ignored, never read
            name = urlsplit(self.path).path.removeprefix("/api/launch/")
            if name not in SCENARIOS or not self.path.startswith("/api/launch/"):
                return self.json(404, {"error": "Not found."})
            if not launcher:
                return self.json(503, {"error": "This site is not connected to the live system."})
            started = launcher.launch(name)
            if answers:
                answers.forget()
            self.json(202 if started else 429, {"wait": launcher.wait_seconds(), "current": launcher.current})

        def log_message(self, text, *args):
            log.debug(text, *args)  # visitors' addresses are not kept

    return Handler


def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    folder, servers = os.getenv("LIVE_DIR"), os.getenv("KAFKA_BOOTSTRAP_SERVERS")
    launcher = None
    if folder and servers:
        from replay import Sender

        launcher = Launcher(Sender(servers, os.getenv("KAFKA_TOPIC", "transactions-live")).send)
    server = Server(("0.0.0.0", int(os.getenv("PORT", "8501"))),
                    handler(Live(folder) if folder else None, launcher, load_site(ROOT / "site")))
    log.info("serving on port %d, live data: %s", server.server_port, bool(folder))
    server.serve_forever()


if __name__ == "__main__":
    main()
