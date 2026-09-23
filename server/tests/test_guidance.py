# SPDX-License-Identifier: AGPL-3.0-or-later
import re
import unittest
from enki.guidance.builder import full_guide, chapter_guide


class GuidanceTests(unittest.TestCase):
    def test_complete_guide_and_token_estimate(self):
        text = full_guide()
        print(f"Vollständiger Leitfaden: {len(text)} Zeichen, ca. {len(text) / 4:.0f} Tokens (Zeichen/4).")
        without_examples = re.sub(r"```.*?```", "", text, flags=re.DOTALL)
        self.assertEqual(len(re.findall(r"^### \d+\.", without_examples, re.MULTILINE)), 27)
        for part in "ABCDEFGHI":
            self.assertIn(f"Teil {part}", text)
        for obsolete in ("bootstrap_astro", "Code Interpreter", "Wheel", "ZIP", "Websuche", "Kein Offline-Ortsatlas"):
            self.assertNotIn(obsolete, text)
        for rule in ("Stilkontrolle", "HERZLICH-KLAR", "3.500", "calculate_chart", "Minderjährigen"):
            self.assertIn(rule, text)
        self.assertIn("per `place_id`", text)
        self.assertIn('`match: "similar"`', text)
        self.assertIsNone(re.search(r"^[d-g]\) ", text, re.MULTILINE))

    def test_chapters_are_selective_and_keep_style(self):
        for part in "ABCDEFGHI":
            guide = chapter_guide(part)
            headings = re.findall(r"^## \d+\. [^\n]*Teil ([A-I]) ·", guide, re.MULTILINE)
            self.assertEqual(headings, [part])
            self.assertIn("Stilkontrolle", guide)
            self.assertIn("Verbindliche Gewichtung", guide)
        self.assertIn("Keine Anrede-Rückfrage", full_guide("self"))
        self.assertIn("Keine Anrede-Rückfrage", full_guide("other"))
        unknown = full_guide("unknown")
        self.assertIn("Perspektivfrage stellt ausschließlich das Widget", unknown)
        self.assertIn("Niemals selbst im Text fragen", unknown)
