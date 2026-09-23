# SPDX-License-Identifier: AGPL-3.0-or-later
import json
from dataclasses import replace
import unittest
from unittest.mock import patch

import httpx
from mcp.shared.memory import create_connected_server_and_client_session

from enki.app import SKY_URI, create_app, create_mcp
from tests.support import scratch_dir, test_config


class SkyAssetTests(unittest.IsolatedAsyncioTestCase):
    async def test_standalone_page_is_served_with_substituted_origin(self):
        with scratch_dir() as folder:
            sky = folder / "enki-sky.html"
            sky.write_text("<!doctype html><title>Enki 3D</title><script>const o='__ENKI_PUBLIC_ORIGIN__',"
                           "b='__ENKI_ASSET_BASE__';</script>", "utf-8")
            config = replace(test_config(), sky_path=sky, public_origin="https://beispiel.test")
            with patch("enki.app.Config.from_env", return_value=config):
                app = create_app()
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
                response = await client.get("/himmel3d")
            self.assertEqual(response.status_code, 200)
            self.assertTrue(response.headers["content-type"].startswith("text/html"))
            self.assertIn("https://beispiel.test", response.text)
            self.assertIn("https://beispiel.test/himmel/", response.text)
            self.assertNotIn("__ENKI_", response.text)

    async def test_standalone_page_absent_without_built_view(self):
        with scratch_dir() as folder:
            config = replace(test_config(), sky_path=folder / "fehlt.html")
            with patch("enki.app.Config.from_env", return_value=config):
                app = create_app()
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
                self.assertEqual((await client.get("/himmel3d")).status_code, 404)

    async def test_static_route_uses_manifest_allowlist_and_rejects_traversal(self):
        with scratch_dir() as folder:
            filename = "milchstrasse-hoch.123456789abc.webp"
            (folder / filename).write_bytes(b"webp-test")
            (folder / "nicht-gelistet.123456789abc.webp").write_bytes(b"secret")
            (folder / "manifest.json").write_text(json.dumps({"files": {"milchstrasse-hoch": {"filename": filename}}}), "utf-8")
            config = replace(test_config(), sky_assets_path=folder)
            with patch("enki.app.Config.from_env", return_value=config):
                app = create_app()
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
                response = await client.get("/himmel/" + filename)
                self.assertEqual((response.status_code, response.content), (200, b"webp-test"))
                self.assertEqual(response.headers["access-control-allow-origin"], "*")
                self.assertIn("immutable", response.headers["cache-control"])
                self.assertEqual((await client.get("/himmel/nicht-gelistet.123456789abc.webp")).status_code, 404)
                self.assertEqual((await client.get("/himmel/../manifest.json")).status_code, 404)
                self.assertEqual((await client.get("/himmel/%2e%2e%2fmanifest.json")).status_code, 404)

    async def test_sky_csp_and_placeholders_with_public_origin(self):
        with scratch_dir() as folder:
            sky = folder / "sky.html"; sky.write_text("base=__ENKI_ASSET_BASE__;manifest=__ENKI_ASSET_MANIFEST__", "utf-8")
            assets = folder / "assets"; assets.mkdir(); filename = "mond.123456789abc.webp"
            (assets / filename).write_bytes(b"moon")
            (assets / "manifest.json").write_text(json.dumps({"files": {"mond": {"filename": filename}}}), "utf-8")
            config = replace(test_config(), sky_path=sky, sky_assets_path=assets, public_origin="https://enki.example")
            async with create_connected_server_and_client_session(create_mcp(config)) as client:
                resource = (await client.read_resource(SKY_URI)).contents[0]
            self.assertIn("https://enki.example/himmel/", resource.text)
            self.assertNotIn("__ENKI_ASSET_", resource.text)
            self.assertEqual(resource.meta["openai/widgetCSP"]["resource_domains"], ["https://enki.example"])
            self.assertEqual(resource.meta["openai/widgetCSP"]["connect_domains"], ["https://enki.example"])

    async def test_without_origin_keeps_csp_empty_and_disables_external_base(self):
        with scratch_dir() as folder:
            sky = folder / "sky.html"; sky.write_text("base=__ENKI_ASSET_BASE__;manifest=__ENKI_ASSET_MANIFEST__", "utf-8")
            config = replace(test_config(), sky_path=sky, sky_assets_path=folder, public_origin=None)
            async with create_connected_server_and_client_session(create_mcp(config)) as client:
                resource = (await client.read_resource(SKY_URI)).contents[0]
            self.assertIn("base=;", resource.text)
            self.assertEqual(resource.meta["openai/widgetCSP"]["resource_domains"], [])
            self.assertEqual(resource.meta["openai/widgetCSP"]["connect_domains"], [])
