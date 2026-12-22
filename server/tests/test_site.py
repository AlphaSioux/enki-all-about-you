# SPDX-License-Identifier: AGPL-3.0-or-later
"""Begleitseiten für das Listing: vollständig nur mit Herausgeberdaten, Werte immer escaped."""
import os
import unittest
from unittest.mock import patch
import httpx
from enki.app import create_app
from tests.support import test_config

LEGAL = ("/support", "/datenschutz", "/nutzungsbedingungen", "/impressum")
PUBLISHER = {"ENKI_PUBLISHER_NAME": "Erika <Muster>", "ENKI_PUBLISHER_ADDRESS": "Teststraße 1; 1010 Wien; Österreich",
             "ENKI_SUPPORT_EMAIL": "support@example.org"}


class SiteTests(unittest.IsolatedAsyncioTestCase):
    async def fetch(self, env, paths):
        with patch.dict(os.environ, {"ENKI_URL_SECRET": test_config().secret, **env}), \
             patch("enki.app.initialize"), patch("enki.app.PlaceIndex.verify"):
            for key in set(PUBLISHER) - set(env):
                os.environ.pop(key, None)
            app = create_app()
            async with app.router.lifespan_context(app):
                async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://localhost:8000") as http:
                    return {path: await http.get(path) for path in paths}

    async def test_legal_pages_need_publisher_data(self):
        responses = await self.fetch({}, ("/", "/site/style.css", "/site/enki-banner.webp", *LEGAL))
        self.assertEqual(responses["/"].status_code, 200)
        self.assertEqual(responses["/site/enki-banner.webp"].headers["content-type"], "image/webp")
        self.assertEqual(responses["/site/style.css"].status_code, 200)
        for path in LEGAL:
            self.assertEqual(responses[path].status_code, 503, path)

    async def test_pages_render_escaped_publisher_data_without_scripts(self):
        responses = await self.fetch(PUBLISHER, ("/", *LEGAL))
        for path, response in responses.items():
            with self.subTest(path=path):
                self.assertEqual(response.status_code, 200)
                self.assertIn("default-src 'none'", response.headers["content-security-policy"])
                self.assertNotIn("<script", response.text)
                self.assertNotIn("$", response.text)
                self.assertNotIn("<Muster>", response.text)
        impressum = responses["/impressum"].text
        self.assertIn("Erika &lt;Muster&gt;", impressum)
        self.assertIn("Teststraße 1<br>1010 Wien<br>Österreich", impressum)
        self.assertIn("mailto:support@example.org", responses["/support"].text)
        self.assertIn("speichert keine Eingaben", responses["/datenschutz"].text)
