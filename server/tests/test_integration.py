# SPDX-License-Identifier: AGPL-3.0-or-later
from concurrent.futures import ThreadPoolExecutor
import json
import unittest
from unittest.mock import patch

import jsonschema
from enki.engine.astro import calculate
from enki.engine.runtime import initialize
from enki.geo.search import PlaceIndex
from tests.support import REFERENCE, test_config
from tests.test_contracts import with_client


class EngineIntegrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        config = test_config()
        initialize(config.ephe_path, config.manifest_path)

    def test_parallel_calculations_are_identical(self):
        reference = calculate(REFERENCE)
        with ThreadPoolExecutor(max_workers=8) as pool:
            results = list(pool.map(calculate, [dict(REFERENCE) for _ in range(24)]))
        self.assertTrue(all(result == reference for result in results))


class GeoIntegrationTests(unittest.TestCase):
    def test_real_geonames_wien_frankfurt_unknown(self):
        index = PlaceIndex(test_config().geo_path)
        index.verify()
        vienna = index.search("Wien")[0]
        self.assertEqual((vienna["country_code"], vienna["timezone"]), ("AT", "Europe/Vienna"))
        self.assertEqual(index.resolve("Wien")[0]["place_id"], vienna["place_id"])
        chosen, frankfurt = index.resolve("Frankfurt")
        self.assertIsNone(chosen)
        self.assertGreaterEqual(len(frankfurt), 2)
        self.assertTrue(any("Main" in p["name"] for p in frankfurt))
        self.assertTrue(any("Oder" in p["name"] for p in frankfurt))
        self.assertEqual(index.search("ZZZUnbekannterOrtZZZ"), [])


class ChartContractTests(unittest.IsolatedAsyncioTestCase):
    @classmethod
    def setUpClass(cls):
        config = test_config()
        initialize(config.ephe_path, config.manifest_path)
        PlaceIndex(config.geo_path).verify()

    @with_client
    async def test_reference_and_model_widget_separation(self):
        response = await self.client.call_tool("calculate_chart", {**REFERENCE, "perspective": "self", "name": "Referenzperson"})
        self.assertFalse(response.isError, response.content)
        chart = response.structuredContent
        self.assertEqual(chart["status"], "calculated")
        self.assertEqual(chart["planets"]["Sonne"]["display"], "14°07′")
        self.assertEqual(chart["planets"]["Sonne"]["sign"], "Jungfrau")
        self.assertEqual(chart["perspective"], "self")
        self.assertEqual(chart["input"]["utc"], "1988-09-06T12:30:00+00:00")
        self.assertEqual(len(chart["cusps"]), 12)
        self.assertIn("returned_flags", response.meta["chart"]["planets"]["Sonne"])
        self.assertNotIn("name", response.meta["chart"]["input"])
        self.assertEqual(chart["input"]["name"], "Referenzperson")
        self.assertNotIn("returned_flags", json.dumps(chart))
        self.assertNotIn("jd_ut1", response.content[0].text)
        self.assertIn("Teil I", response.content[0].text)
        tools = {t.name: t for t in (await self.client.list_tools()).tools}
        jsonschema.validate(chart, tools["calculate_chart"].outputSchema)

    @with_client
    async def test_offline_place_resolution(self):
        args = {"date": REFERENCE["date"], "time": REFERENCE["time"], "place_query": "Frankfurt"}
        with patch("enki.app.astro.calculate", side_effect=AssertionError("Darf bei Mehrdeutigkeit nicht rechnen")):
            response = await self.client.call_tool("calculate_chart", args)
        self.assertFalse(response.isError)
        self.assertEqual(response.structuredContent["status"], "needs_place_choice")
        self.assertGreaterEqual(len(response.structuredContent["candidates"]), 2)
        self.assertTrue(all(p["place_id"] > 0 and p["match"] == "exact"
                            for p in response.structuredContent["candidates"]))
        self.assertIsNone(response.meta)
        response = await self.client.call_tool("calculate_chart", {**args, "place_query": "Wien",
                                                                    "perspective": "self"})
        self.assertFalse(response.isError)
        self.assertIn("Stadtzentrum", response.structuredContent["input"]["assumption"])
        self.assertIn("discarded_alternatives", response.structuredContent["input"])

    @with_client
    async def test_selected_place_id_uses_index_label(self):
        candidate = (await self.client.call_tool("search_places", {"query": "Wien"})).structuredContent["candidates"][0]
        response = await self.client.call_tool("calculate_chart", {
            "date": REFERENCE["date"], "time": REFERENCE["time"], "place_id": candidate["place_id"],
            "perspective": "self"})
        self.assertFalse(response.isError)
        self.assertIn(candidate["name"], response.structuredContent["input"]["place"])
        self.assertIn(candidate["country_code"], response.structuredContent["input"]["place"])
        self.assertIn("Stadtzentrum", response.structuredContent["input"]["assumption"])
        for field in ("lat", "lon", "timezone"):
            self.assertEqual(response.meta["chart"]["input"][field], candidate[field])

    @with_client
    async def test_engine_errors_are_german(self):
        cases = [({"lat": 66.0}, "Breite"), ({"date": "1799-09-06"}, "1800 bis 2399"),
                 ({"date": "2400-09-06"}, "1800 bis 2399"),
                 ({"date": "2024-03-31", "time": "02:30"}, "existiert"),
                 ({"date": "2024-10-27", "time": "02:30"}, "Doppelte"),
                 ({"timezone": "Unbekannt/Unbekannt"}, "IANA-Zeitzone")]
        for changed, expected in cases:
            with self.subTest(expected=expected):
                response = await self.client.call_tool("calculate_chart", {**REFERENCE, "perspective": "self", **changed})
                self.assertTrue(response.isError)
                self.assertIn(expected, response.content[0].text)
                self.assertNotIn("Traceback", response.content[0].text)
