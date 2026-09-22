# SPDX-License-Identifier: AGPL-3.0-or-later
from pathlib import Path
import unittest
from unittest.mock import patch
import zipfile

from enki.geo.build_index import build_index
from enki.geo.search import PlaceIndex, normalize
from tests.support import scratch_dir


class GeoUnitTests(unittest.TestCase):
    def test_resolution_thresholds(self):
        index = PlaceIndex("unused.sqlite")
        # Nur Einwohnerzahlen testen; keine erfundenen geografischen Rechenwerte.
        for largest, second, expected in [(500000, 49999, True), (500000, 50000, False),
                                           (499990, 49999, True), (499989, 49999, False),
                                           (0, 0, False), (1, 0, True)]:
            candidates = [{"population": largest}, {"population": second}]
            with self.subTest(largest=largest, second=second), patch.object(index, "exact", return_value=candidates):
                chosen, alternatives = index.resolve("Wien")
                self.assertEqual(chosen is not None, expected)
                self.assertEqual(alternatives, candidates[1:] if expected else candidates)

    def test_single_exact_and_prefix_are_not_confused(self):
        index = PlaceIndex("unused.sqlite")
        candidate = {"population": 0}
        with patch.object(index, "exact", return_value=[candidate]):
            self.assertEqual(index.resolve("Wien"), (candidate, []))
        with patch.object(index, "exact", return_value=[]), patch.object(index, "search", return_value=[candidate]):
            self.assertEqual(index.resolve("Wie"), (None, [candidate]))

    def test_build_and_fts_with_reference_coordinates(self):
        with scratch_dir() as folder:
            root = Path(folder)
            (root / "countryInfo.txt").write_text("# Kommentar\nAT\tAUT\t040\tAU\tAustria\n", "utf-8")
            (root / "admin1CodesASCII.txt").write_text("AT.09\tVienna\tVienna\t2761367\n", "utf-8")
            row = ["2761369", "Vienna", "Vienna", "Wien,WIEN,WiÉn", "48.2082", "16.3738", "P", "PPLC",
                   "AT", "", "09", "", "", "", "0", "", "", "Europe/Vienna", "1988-09-06"]
            with zipfile.ZipFile(root / "cities500.zip", "w") as archive:
                archive.writestr("cities500.txt", "\t".join(row) + "\n")
            build_index(root, root / "places.sqlite")
            index = PlaceIndex(root / "places.sqlite")
            index.verify()
            for query in ("Wien", "WIEN", "wién", "Wie", '"Wien"'):
                candidates = index.search(query)
                self.assertEqual(len(candidates), 1)
                self.assertEqual(candidates[0]["timezone"], "Europe/Vienna")
                self.assertEqual(candidates[0]["country_code"], "AT")
                self.assertEqual(candidates[0]["place_id"], 2761369)
                self.assertNotIn("id", candidates[0])
                self.assertEqual(candidates[0]["match"], "exact" if query in ("Wien", "WIEN", "wién") else "similar")
            self.assertEqual(index.get_by_id(2761369)["name"], "Vienna")
            self.assertIsNone(index.get_by_id(1))
            chosen, similar = index.resolve("Wie")
            self.assertIsNone(chosen)
            self.assertTrue(all(p["match"] == "similar" for p in similar))
            self.assertEqual(index.search("ZZZUnbekannterOrtZZZ"), [])
            self.assertEqual(index.search('" OR *'), [])
        self.assertEqual(normalize("  WIÉN  "), "wien")
