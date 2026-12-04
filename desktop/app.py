#!/usr/bin/env python3
"""Desktop launcher for Evergreen Run Planner.

Serves the app from a local HTTP server (so the service worker, modules and
localStorage all behave exactly as they do on the hosted site) and opens it in
a dedicated app window. Tries, in order:

  1. pywebview, if installed — a real native window
  2. Chrome / Edge / Brave in --app mode — a chromeless window
  3. the default browser

Run:  python desktop/app.py
"""
import http.server
import os
import shutil
import socket
import socketserver
import subprocess
import sys
import threading
import time
import webbrowser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROFILE = os.path.join(ROOT, "desktop", "data", "browser_profile")


def free_port(preferred=8787):
    for port in (preferred, 0):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", port))
                return s.getsockname()[1]
            except OSError:
                continue
    raise RuntimeError("no free port")


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def end_headers(self):
        # never serve a stale app from the HTTP cache during development
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *a):
        pass


class Server(socketserver.ThreadingTCPServer):
    daemon_threads = True
    allow_reuse_address = True


def serve(port):
    httpd = Server(("127.0.0.1", port), Handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def find_browser():
    candidates = []
    if sys.platform.startswith("win"):
        pf = [os.environ.get("PROGRAMFILES", r"C:\Program Files"),
              os.environ.get("PROGRAMFILES(X86)", r"C:\Program Files (x86)"),
              os.environ.get("LOCALAPPDATA", "")]
        rel = [r"Google\Chrome\Application\chrome.exe",
               r"Microsoft\Edge\Application\msedge.exe",
               r"BraveSoftware\Brave-Browser\Application\brave.exe"]
        for base in pf:
            for r in rel:
                candidates.append(os.path.join(base, r))
    elif sys.platform == "darwin":
        candidates += [
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
            "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
        ]
    else:
        for name in ("google-chrome", "chromium", "chromium-browser", "microsoft-edge", "brave-browser"):
            found = shutil.which(name)
            if found:
                candidates.append(found)
    for c in candidates:
        if c and os.path.exists(c):
            return c
    return None


def main():
    port = free_port()
    serve(port)
    url = "http://127.0.0.1:%d/index.html" % port
    time.sleep(0.3)
    print("Evergreen Run Planner — serving %s" % url)

    try:
        import webview  # type: ignore
        webview.create_window("Evergreen Run Planner", url, width=1500, height=950, min_size=(900, 600))
        webview.start()
        return
    except Exception:
        pass

    browser = find_browser()
    if browser:
        os.makedirs(PROFILE, exist_ok=True)
        args = [browser, "--app=" + url, "--user-data-dir=" + PROFILE,
                "--window-size=1500,950", "--no-first-run", "--no-default-browser-check"]
        try:
            proc = subprocess.Popen(args)
            print("Opened in an app window. Close the window to quit.")
            proc.wait()
            return
        except Exception as e:
            print("Could not start %s (%s); falling back to the default browser." % (browser, e))

    webbrowser.open(url)
    print("Opened in your default browser. Press Ctrl+C here to stop the server.")
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
