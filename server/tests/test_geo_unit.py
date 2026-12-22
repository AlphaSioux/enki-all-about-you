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

    def test_parentheses_in_existing_exact_city_name_are_preserved(self):
        index = PlaceIndex("unused.sqlite")
        with patch.object(index, "_exact_city", return_value=[{"place_id": 2761369}]):
            self.assertEqual(index._query_parts("Wien (Vienna)"), ("Wien (Vienna)", ()))

    def test_qualifier_filters_before_limit_and_preserves_ambiguity(self):
        # Öffentliche GeoNames-Ortsdatensätze, keine Geburtsdaten.
        # Die Werte stammen aus der bestehenden ENKI-Ortssuche.
        with scratch_dir() as folder:
            root = Path(folder)
            (root / "countryInfo.txt").write_text("DE\tDEU\t276\tGM\tGermany\nCH\tCHE\t756\tSZ\tSwitzerland\n", "utf-8")
            (root / "admin1CodesASCII.txt").write_text(
                "DE.05\tHesse\tHesse\t2905330\nDE.11\tBrandenburg\tBrandenburg\t2945356\nCH.ZH\tZurich\tZurich\t2657895\n", "utf-8")
            rows = [
                ["2925533", "Frankfurt am Main", "Frankfurt am Main", "Frankfurt", "50.11552", "8.68417",
                 "P", "PPL", "DE", "", "05", "", "", "", "650000", "", "", "Europe/Berlin", "2000-01-01"],
                ["2925535", "Frankfurt (Oder)", "Frankfurt (Oder)", "Frankfurt", "52.34714", "14.55062",
                 "P", "PPL", "DE", "", "11", "", "", "", "57107", "", "", "Europe/Berlin", "2000-01-01"],
                ["2657896", "Zürich", "Zurich", "Zuerich", "47.36667", "8.55",
                 "P", "PPL", "CH", "", "ZH", "", "", "", "415367", "", "", "Europe/Zurich", "2000-01-01"],
            ]
            with zipfile.ZipFile(root / "cities500.zip", "w") as archive:
                archive.writestr("cities500.txt", "\n".join("\t".join(row) for row in rows) + "\n")
            build_index(root, root / "places.sqlite")
            index = PlaceIndex(root / "places.sqlite")
            chosen, alternatives = index.resolve("Frankfurt, Deutschland")
            self.assertIsNone(chosen)
            self.assertEqual([p["place_id"] for p in alternatives], [2925533, 2925535])
            # Der bevölkerungsärmere Ort darf durch LIMIT nicht verloren gehen.
            self.assertEqual([p["place_id"] for p in index.search("Frankfurt, Brandenburg", limit=1)], [2925535])
            self.assertEqual(index.resolve("Frankfurt, Hessen, Deutschland")[0]["place_id"], 2925533)
            self.assertEqual(index.resolve("Frankfurt (Oder)")[0]["place_id"], 2925535)
            self.assertEqual(index.resolve("Frankfurt (Oder), Deutschland")[0]["place_id"], 2925535)
            self.assertEqual(index.resolve("Frankfurt, Österreich"), (None, []))
            for query in ("Zürich, Schweiz", "Zurich, CH", "Zuerich Schweiz", "Zürich (Switzerland)"):
                self.assertEqual(index.resolve(query)[0]["place_id"], 2657896)
            self.assertEqual(index.resolve("Zürich, Deutschland"), (None, []))
            # „Main“ ist weder Land noch Region: beide Frankfurt zur Auswahl, keine Automatik.
            chosen, offered = index.resolve("Frankfurt, Main")
            self.assertIsNone(chosen)
            self.assertEqual([p["place_id"] for p in offered], [2925533, 2925535])
            self.assertEqual(index.resolve("Frankfurt, Main, Brandenburg"), (None, [index.get_by_id(2925535) | {"match": "exact"}]))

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
            # Qualifizierte Eingaben: Ortsauflösung bleibt auf denselben
            # geprüften Referenzort beschränkt und akzeptiert keine Widersprüche.
            for query in ("Wien, Österreich", "Wien, Oesterreich", "WIEN, AT",
                          "Vienna, Austria", "Wien Österreich", "Wien AT",
                          "Wien (Österreich)", "Wien, Vienna, Austria (AT)",
                          "Wien, Wien, Österreich", "Wien, AT, Austria"):
                with self.subTest(qualified=query):
                    found = index.search(query)
                    self.assertEqual([p["place_id"] for p in found], [2761369])
                    self.assertEqual(found[0]["match"], "exact")
                    self.assertIn(normalize(index.city_part(query)), {"wien", "vienna"})
                    chosen, alternatives = index.resolve(query)
                    self.assertEqual(chosen["place_id"], 2761369)
                    self.assertEqual(alternatives, [])
            for query in ("Wien, Deutschland", "Wien, DE", "Wien Deutschland",
                          "Wien, Bayern, Österreich", "Wien, Österreich, Germany",
                          "Unbekannt, Österreich",
                          "Wie, DE", "Wien (Deutschland)"):
                with self.subTest(conflict=query):
                    self.assertEqual(index.search(query), [])
                    self.assertEqual(index.resolve(query), (None, []))
            # Ein unbekannter Zusatz wird ignoriert, aber nie automatisch gewählt.
            chosen, offered = index.resolve("Wien, UnbekannteRegion")
            self.assertIsNone(chosen)
            self.assertEqual([p["place_id"] for p in offered], [2761369])
            chosen, similar = index.resolve("Wie, Österreich")
            self.assertIsNone(chosen)
            self.assertEqual([(p["place_id"], p["match"]) for p in similar], [(2761369, "similar")])
            self.assertEqual(index.get_by_id(2761369)["name"], "Vienna")
            self.assertIsNone(index.get_by_id(1))
            chosen, similar = index.resolve("Wie")
            self.assertIsNone(chosen)
            self.assertTrue(all(p["match"] == "similar" for p in similar))
            self.assertEqual(index.search("ZZZUnbekannterOrtZZZ"), [])
            self.assertEqual(index.search('" OR *'), [])
        self.assertEqual(normalize("  WIÉN  "), "wien")
