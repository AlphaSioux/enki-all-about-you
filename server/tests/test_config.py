# SPDX-License-Identifier: AGPL-3.0-or-later
import os
import unittest
from unittest.mock import patch
from enki.app import create_app
from enki.config import Config


class ConfigTests(unittest.TestCase):
    def test_missing_short_or_unsafe_secret_prevents_start(self):
        for secret in ("", "short", "x" * 23, "x" * 24 + "/", " " * 30):
            with self.subTest(length=len(secret)), patch.dict(os.environ, {"ENKI_URL_SECRET": secret}):
                with self.assertRaisesRegex(RuntimeError, "mindestens 24"):
                    create_app()

    def test_valid_secret(self):
        with patch.dict(os.environ, {"ENKI_URL_SECRET": "x" * 24}):
            self.assertEqual(Config.from_env().secret, "x" * 24)

    def test_widget_domain_must_be_https_origin(self):
        for domain in ("http://enki.example.org", "https://enki.example.org/mcp", "enki.example.org"):
            with self.subTest(domain=domain), patch.dict(os.environ, {"ENKI_URL_SECRET": "x" * 24,
                                                                      "ENKI_WIDGET_DOMAIN": domain}):
                with self.assertRaisesRegex(RuntimeError, "HTTPS-Origin"):
                    Config.from_env()
        with patch.dict(os.environ, {"ENKI_URL_SECRET": "x" * 24, "ENKI_WIDGET_DOMAIN": "https://enki.example.org"}):
            self.assertEqual(Config.from_env().widget_domain, "https://enki.example.org")
        with patch.dict(os.environ, {"ENKI_URL_SECRET": "x" * 24, "ENKI_WIDGET_DOMAIN": "https://Enki.Example.org/"}):
            self.assertEqual(Config.from_env().widget_domain, "https://enki.example.org")

    def test_openai_challenge_rejects_unexpected_characters(self):
        for token in ("kurz", "token mit leerzeichen", "token<script>"):
            with self.subTest(token=token), patch.dict(os.environ, {"ENKI_URL_SECRET": "x" * 24,
                                                                    "ENKI_OPENAI_CHALLENGE": token}):
                with self.assertRaisesRegex(RuntimeError, "ENKI_OPENAI_CHALLENGE"):
                    Config.from_env()

