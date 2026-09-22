# SPDX-License-Identifier: AGPL-3.0-or-later
"""Transporttest mit kontrollierter Initialisierung; kein Ersatz für den Docker-Rauchtest."""
import os
import unittest
from unittest.mock import patch
import httpx
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client
from enki.app import create_app
from tests.support import test_config


class HttpTests(unittest.IsolatedAsyncioTestCase):
    async def test_http_route_health_and_mcp(self):
        config = test_config()
        with patch.dict(os.environ, {"ENKI_URL_SECRET": config.secret}), \
             patch("enki.app.initialize") as initialize, patch("enki.app.PlaceIndex.verify"):
            app = create_app()
            async with app.router.lifespan_context(app):
                async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://localhost:8000") as http:
                    health = await http.get("/healthz")
                    self.assertEqual((health.status_code, health.text), (200, "ok"))
                    self.assertEqual((await http.post("/mcp/incorrect")).status_code, 404)
                    async with streamable_http_client("http://localhost:8000/mcp/" + config.secret, http_client=http) as (read, write, _):
                        async with ClientSession(read, write) as client:
                            await client.initialize()
                            self.assertEqual(len((await client.list_tools()).tools), 5)
                            self.assertEqual((await client.call_tool("enki_open", {})).structuredContent, {"status": "empty"})
            initialize.assert_called_once()

    async def test_failed_initialization_prevents_serving(self):
        with patch.dict(os.environ, {"ENKI_URL_SECRET": test_config().secret}), \
             patch("enki.app.initialize", side_effect=RuntimeError("Ephemeriden fehlen")):
            app = create_app()
            with self.assertRaisesRegex(RuntimeError, "Ephemeriden fehlen"):
                async with app.router.lifespan_context(app):
                    self.fail("Server darf bei fehlenden Ephemeriden nicht bereit werden.")
