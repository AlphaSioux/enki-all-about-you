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

