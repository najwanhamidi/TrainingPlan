"""Automated end-to-end verification for Evergreen Run Planner desktop + web modules."""

from __future__ import annotations

import json
import shutil
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "desktop" / "data"
EDGE_EXE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"


def free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def http_get(url: str) -> tuple[int, str, str]:
    with urllib.request.urlopen(url, timeout=5) as resp:
        ctype = resp.headers.get("Content-Type", "")
        return resp.status, ctype, resp.read().decode("utf-8")


def http_post_json(url: str, payload: dict) -> tuple[int, dict]:
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=5) as resp:
        return resp.status, json.loads(resp.read().decode("utf-8"))


def run_tests() -> int:
    port = free_port()
    base = f"http://127.0.0.1:{port}"

    proc = subprocess.Popen(
        [sys.executable, str(ROOT / "desktop" / "app.py"), "--no-window", "--port", str(port)],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )

    try:
        # Wait for server ready
        deadline = time.time() + 10
        ready = False
        while time.time() < deadline:
            try:
                status, _, body = http_get(f"{base}/api/health")
                if status == 200 and json.loads(body).get("ok"):
                    ready = True
                    break
            except Exception:
                time.sleep(0.15)
        assert ready, "Desktop HTTP server did not become ready in time"
        print("[OK] Desktop server health check passed")

        # Verify static files and MIME types
        for path, expected_mime in [
            ("/index.html", "text/html"),
            ("/css/styles.css", "text/css"),
            ("/js/app.js", "javascript"),
            ("/js/physiology.js", "javascript"),
            ("/manifest.json", "json"),
        ]:
            status, ctype, body = http_get(f"{base}{path}")
            assert status == 200 and len(body) > 20, f"Failed GET {path}"
            assert expected_mime in ctype.lower(), f"Bad MIME for {path}: {ctype}"
        print("[OK] Static files & ES module MIME types verified")

        # Verify state persistence round-trip
        test_payload = {"lthr": 178, "raceTimeSec": 1140, "testMarker": "e2e_ok"}
        st_code, post_res = http_post_json(f"{base}/api/state", test_payload)
        assert st_code == 200 and post_res.get("ok"), "POST /api/state failed"
        _, _, state_body = http_get(f"{base}/api/state")
        loaded = json.loads(state_body)
        assert loaded["state"]["testMarker"] == "e2e_ok", "GET /api/state round-trip mismatch"
        print("[OK] Desktop JSON state persistence round-trip passed")

        # Headless Edge: run JS selftest.html
        selftest_res = subprocess.run(
            [
                EDGE_EXE,
                "--headless=new",
                "--disable-gpu",
                "--dump-dom",
                "--virtual-time-budget=4000",
                f"{base}/tests/selftest.html",
            ],
            capture_output=True,
            text=True,
            timeout=25,
        )
        assert selftest_res.returncode == 0, f"Headless Edge selftest failed: {selftest_res.stderr}"
        dom = selftest_res.stdout
        if "SELFTEST_PASSED" not in dom:
            print(dom)
            raise AssertionError("selftest.html did not report SELFTEST_PASSED")
        print("[OK] Headless Edge JS unit & integration suite (selftest.html) -> SELFTEST_PASSED")

        # Headless Edge: verify live index.html renders plan cards & KPIs
        app_res = subprocess.run(
            [
                EDGE_EXE,
                "--headless=new",
                "--disable-gpu",
                "--dump-dom",
                "--virtual-time-budget=4000",
                f"{base}/index.html",
            ],
            capture_output=True,
            text=True,
            timeout=25,
        )
        assert app_res.returncode == 0, f"Headless Edge index.html failed: {app_res.stderr}"
        app_dom = app_res.stdout
        assert "Week 1" in app_dom and "NSA Short Sub-T" in app_dom and "VDOT 52" in app_dom, (
            "index.html did not render live training plan DOM"
        )
        print("[OK] Headless Edge live index.html rendering verified (Week 1, Sub-T, VDOT 52.8 present)")

    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
        # Clean up test state artifact so workspace stays clean
        state_file = DATA_DIR / "app_state.json"
        if state_file.exists():
            state_file.unlink()
        if DATA_DIR.exists() and not any(DATA_DIR.iterdir()):
            shutil.rmtree(DATA_DIR, ignore_errors=True)

    print("\nALL E2E TESTS PASSED SUCCESSFULLY.")
    return 0


if __name__ == "__main__":
    raise SystemExit(run_tests())
