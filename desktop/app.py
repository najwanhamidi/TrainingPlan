"""Evergreen Run Planner — Native Windows Desktop Counterpart.

Zero-dependency Python standard library launcher that:
1. Serves the web app locally on 127.0.0.1 with proper ES-module MIME types.
2. Persists athlete config & workout logs atomically to desktop/data/app_state.json.
3. Provides native Windows Save-As file dialogs for .ics, .csv, and .json exports.
4. Opens in a standalone chromeless app window via pywebview or Microsoft Edge/Chrome --app.
"""

from __future__ import annotations

import argparse
import functools
import http.server
import json
import mimetypes
import os
import shutil
import socketserver
import subprocess
import sys
import tempfile
import threading
import webbrowser
from pathlib import Path
from urllib.parse import urlparse

# Force correct MIME types on Windows (registry can map .js to text/plain)
mimetypes.init()
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/javascript", ".mjs")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("image/svg+xml", ".svg")
mimetypes.add_type("application/json", ".json")
mimetypes.add_type("application/manifest+json", ".webmanifest")


def resolve_app_root() -> Path:
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return Path(sys._MEIPASS)
    return Path(__file__).resolve().parent.parent


def resolve_data_dir(app_root: Path) -> Path:
    if getattr(sys, "frozen", False):
        base = Path(os.environ.get("LOCALAPPDATA", Path.home())) / "EvergreenRunPlanner"
        return base / "data"
    return app_root / "desktop" / "data"


def find_chromium_app_browser() -> str | None:
    candidates = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    ]
    for path in candidates:
        if os.path.isfile(path):
            return path
    for name in ("msedge", "chrome", "google-chrome", "chromium"):
        found = shutil.which(name)
        if found:
            return found
    return None


def native_save_dialog(filename: str, content: str) -> dict:
    try:
        import tkinter as tk
        from tkinter import filedialog

        ext = Path(filename).suffix or ".txt"
        filetypes = [
            ("Supported file", f"*{ext}"),
            ("All files", "*.*"),
        ]
        root = tk.Tk()
        root.withdraw()
        root.attributes("-topmost", True)
        chosen = filedialog.asksaveasfilename(
            parent=root,
            title="Export Training Plan",
            initialfile=filename,
            defaultextension=ext,
            filetypes=filetypes,
        )
        root.destroy()
        if not chosen:
            return {"saved": False, "cancelled": True}
        Path(chosen).write_text(content, encoding="utf-8")
        return {"saved": True, "path": chosen}
    except Exception as exc:
        return {"saved": False, "error": str(exc)}


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


class DesktopRequestHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, directory: str, data_dir: Path, **kwargs):
        self.data_dir = data_dir
        self.state_file = data_dir / "app_state.json"
        super().__init__(*args, directory=directory, **kwargs)

    def log_message(self, format: str, *args) -> None:  # noqa: A002
        # Quiet logging in normal desktop runs
        return

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0") or 0)
        raw = self.rfile.read(length) if length > 0 else b"{}"
        return json.loads(raw.decode("utf-8"))

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/health":
            self._send_json(200, {
                "ok": True,
                "mode": "desktop",
                "dataFile": str(self.state_file),
            })
            return

        if parsed.path == "/api/state":
            if self.state_file.is_file():
                try:
                    data = json.loads(self.state_file.read_text(encoding="utf-8"))
                    self._send_json(200, {"ok": True, "state": data})
                    return
                except Exception as exc:
                    self._send_json(500, {"ok": False, "error": str(exc)})
                    return
            self._send_json(200, {"ok": True, "state": None})
            return

        if parsed.path == "/":
            self.path = "/index.html"
        super().do_GET()

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/state":
            try:
                payload = self._read_json_body()
                self.data_dir.mkdir(parents=True, exist_ok=True)
                fd, tmp_name = tempfile.mkstemp(
                    dir=str(self.data_dir), prefix="state_", suffix=".tmp"
                )
                try:
                    with os.fdopen(fd, "w", encoding="utf-8") as fh:
                        json.dump(payload, fh, indent=2)
                    os.replace(tmp_name, self.state_file)
                finally:
                    if os.path.exists(tmp_name):
                        os.remove(tmp_name)
                self._send_json(200, {"ok": True})
            except Exception as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            return

        if parsed.path == "/api/save-file":
            try:
                payload = self._read_json_body()
                filename = str(payload.get("filename") or "training-plan.txt")
                content = str(payload.get("content") or "")
                result = native_save_dialog(filename, content)
                self._send_json(200, result)
            except Exception as exc:
                self._send_json(400, {"saved": False, "error": str(exc)})
            return

        self._send_json(404, {"ok": False, "error": "Unknown API endpoint"})


def start_server(app_root: Path, data_dir: Path, port: int = 0) -> tuple[ThreadingHTTPServer, int]:
    handler = functools.partial(
        DesktopRequestHandler,
        directory=str(app_root),
        data_dir=data_dir,
    )
    server = ThreadingHTTPServer(("127.0.0.1", port), handler)
    actual_port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, actual_port


def launch_desktop_window(url: str, data_dir: Path) -> None:
    # 1. Opportunistically try pywebview if installed
    try:
        import webview  # type: ignore

        webview.create_window("Evergreen Run Planner", url, width=1400, height=900, min_size=(960, 680))
        webview.start()
        return
    except Exception:
        pass

    # 2. Launch standalone chromeless Edge/Chrome --app window with isolated profile
    browser_exe = find_chromium_app_browser()
    if browser_exe:
        profile_dir = data_dir / "browser_profile"
        profile_dir.mkdir(parents=True, exist_ok=True)
        cmd = [
            browser_exe,
            f"--app={url}",
            f"--user-data-dir={profile_dir}",
            "--window-size=1440,920",
            "--no-first-run",
            "--no-default-browser-check",
        ]
        proc = subprocess.Popen(cmd)
        proc.wait()
        return

    # 3. Fallback to default browser
    webbrowser.open(url)
    print(f"Evergreen Run Planner running at {url}. Press Ctrl+C to stop.")
    try:
        threading.Event().wait()
    except KeyboardInterrupt:
        pass


def main() -> None:
    parser = argparse.ArgumentParser(description="Evergreen Run Planner Desktop App")
    parser.add_argument("--port", type=int, default=0, help="Port to bind (0 = ephemeral free port)")
    parser.add_argument("--no-window", action="store_true", help="Run local server without opening a window")
    args = parser.parse_args()

    app_root = resolve_app_root()
    data_dir = resolve_data_dir(app_root)
    data_dir.mkdir(parents=True, exist_ok=True)

    server, port = start_server(app_root, data_dir, args.port)
    url = f"http://127.0.0.1:{port}/index.html"
    print(f"DESKTOP_SERVER_READY {url}", flush=True)

    try:
        if args.no_window:
            threading.Event().wait()
        else:
            launch_desktop_window(url, data_dir)
    except KeyboardInterrupt:
        pass
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
