# SPDX-License-Identifier: AGPL-3.0-or-later
"""Regression des echten SDK-Fehlerpfads ohne Netzwerk oder echtes Secret."""
import os
import subprocess
import sys
import unittest

from tests.support import ROOT


class SmokePrivacyTests(unittest.TestCase):
    def test_initialized_503_does_not_leak_secret_or_path(self):
        program = r'''
import importlib.util
import json
import logging
import os
import sys
import httpx

spec = importlib.util.spec_from_file_location("smoke_mcp", sys.argv[1])
smoke = importlib.util.module_from_spec(spec)
spec.loader.exec_module(smoke)
logging.basicConfig(level=logging.DEBUG, handlers=[logging.StreamHandler(sys.stdout), logging.StreamHandler(sys.stderr)])
received_503 = []

def handle(request):
    if request.method == "GET":
        return httpx.Response(405)
    message = json.loads(request.content)
    if message["method"] == "initialize":
        return httpx.Response(200, json={"jsonrpc": "2.0", "id": message["id"], "result": {
            "protocolVersion": message["params"]["protocolVersion"], "capabilities": {"tools": {}},
            "serverInfo": {"name": "Regressionstest", "version": "1"}}})
    if message["method"] == "notifications/initialized":
        received_503.append(True)
        return httpx.Response(503, text="Fehler an " + str(request.url))
    return httpx.Response(200, json={"jsonrpc": "2.0", "id": message["id"],
        "error": {"code": -32603, "message": "Transportfehler an " + str(request.url)}})

code = smoke.main(http_client=httpx.AsyncClient(transport=httpx.MockTransport(handle)))
if not received_503:
    raise SystemExit(92)
print("HTTP-503-Notification wurde simuliert.")
raise SystemExit(code)
'''
        secret = "test-secret-for-503-regression-only"
        environment = {**os.environ, "ENKI_URL_SECRET": secret, "PYTHONIOENCODING": "utf-8"}
        completed = subprocess.run([sys.executable, "-c", program, str(ROOT / "scripts/smoke_mcp.py")],
            env=environment, capture_output=True, text=True, encoding="utf-8", timeout=20)
        self.assertEqual(completed.returncode, 1, completed.stdout + completed.stderr)
        self.assertIn("HTTP-503-Notification wurde simuliert.", completed.stdout)
        self.assertIn("MCP-Rauchtest fehlgeschlagen", completed.stderr)
        for output in (completed.stdout, completed.stderr):
            self.assertNotIn(secret, output)
            self.assertNotIn("/mcp/", output)
            self.assertNotIn("http://localhost:8000", output)
            self.assertNotIn("Traceback", output)
