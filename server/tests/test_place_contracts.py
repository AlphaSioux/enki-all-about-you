# SPDX-License-Identifier: AGPL-3.0-or-later
"""Orts-/Datenschutzverträge mit echtem Testindex und ausdrücklich ersetzter Engine."""
from dataclasses import replace
from functools import wraps
import unittest
from unittest.mock import patch
import zipfile

import jsonschema
from mcp.shared.memory import create_connected_server_and_client_session
from enki.app import create_mcp
from enki.geo.build_index import build_index
from tests.support import REFERENCE, scratch_dir, test_config


def with_place_client(method):
    @wraps(method)
    async def run(self):
        with scratch_dir() as folder:
            (folder / "countryInfo.txt").write_text("AT\tAUT\t040\tAU\tAustria\n", "utf-8")
            (folder / "admin1CodesASCII.txt").write_text("AT.09\tVienna\tVienna\t2761367\n", "utf-8")
            row = ["2761369", "Vienna", "Vienna", "Wien", str(REFERENCE["lat"]), str(REFERENCE["lon"]),
                   "P", "PPLC", "AT", "", "09", "", "", "", "0", "", "", REFERENCE["timezone"], REFERENCE["date"]]
            with zipfile.ZipFile(folder / "cities500.zip", "w") as archive:
                archive.writestr("cities500.txt", "\t".join(row) + "\n")
            path = folder / "places.sqlite"
            build_index(folder, path)
            config = replace(test_config(), geo_path=path)
            async with create_connected_server_and_client_session(create_mcp(config)) as client:
                self.client = client
                await method(self)
    return run


def engine_result(payload):
    # Nur die Datenübergabe testen; keine astronomische Berechnung vortäuschen.
    return {"input": dict(payload), "utc": "1988-09-06T12:30:00+00:00", "warnings": [],
            "planets": {}, "axes": {}, "cusps": [], "aspects": []}


class PlaceContractTests(unittest.IsolatedAsyncioTestCase):
    @with_place_client
    async def test_valid_id_preserves_label_and_name_stays_out_of_engine(self):
        search = await self.client.call_tool("search_places", {"query": "Wien"})
        place = search.structuredContent["candidates"][0]
        self.assertEqual(place["place_id"], 2761369)
        self.assertEqual(place["match"], "exact")
        with patch("enki.app.astro.calculate", side_effect=engine_result) as engine:
            response = await self.client.call_tool("calculate_chart", {"date": REFERENCE["date"],
                "time": REFERENCE["time"], "name": "Referenzperson", "place_id": place["place_id"],
                "perspective": "self"})
        self.assertFalse(response.isError, response.content)
        self.assertEqual(response.structuredContent["status"], "calculated")
        engine.assert_called_once()
        summary = response.structuredContent["input"]
        self.assertEqual(summary["place"], "Vienna, Vienna, Austria (AT)")
        self.assertEqual(summary["name"], "Referenzperson")
        self.assertIn("Stadtzentrum", summary["assumption"])
        payload = engine.call_args.args[0]
        self.assertNotIn("name", payload)
        self.assertNotIn("place_id", payload)
        self.assertNotIn("name", response.meta["chart"]["input"])
        for field in ("lat", "lon", "timezone"):
            self.assertEqual(payload[field], place[field])
        schema = next(t.outputSchema for t in (await self.client.list_tools()).tools if t.name == "calculate_chart")
        jsonschema.validate(response.structuredContent, schema)

    @with_place_client
    async def test_unknown_perspective_waits_for_widget_before_calculation(self):
        with patch("enki.app.astro.calculate") as engine:
            response = await self.client.call_tool("calculate_chart", {"date": REFERENCE["date"],
                "time": REFERENCE["time"], "name": "Referenzperson", "place_query": "Wien",
                "perspective": "unknown"})
            engine.assert_not_called()
        self.assertFalse(response.isError, response.content)
        self.assertEqual(response.structuredContent["status"], "needs_perspective")
        self.assertEqual(response.structuredContent["place_id"], 2761369)
        self.assertEqual(response.structuredContent["perspective"], "unknown")
        self.assertEqual(response.structuredContent["input"], {
            "name": "Referenzperson", "date": REFERENCE["date"], "time": REFERENCE["time"],
            "time_quality": "exact", "place": "Wien, Vienna, Austria (AT)",
            "timezone": REFERENCE["timezone"]})
        self.assertIsNone(response.meta)
        self.assertIn("NICHT selbst im Chat", response.content[0].text)
        self.assertIn("Widget", response.content[0].text)
        # Der zweite Aufruf wiederholt dieselbe Ortsangabe wie der erste: nur so nennt die
        # fertige Karte denselben Ort wie diese Rückfrage.
        self.assertIn('place_query="Wien"', response.content[0].text)
        self.assertNotIn("lat=", response.content[0].text)
        self.assertNotIn("lon=", response.content[0].text)
        schema = next(t.outputSchema for t in (await self.client.list_tools()).tools
                      if t.name == "calculate_chart")
        jsonschema.validate(response.structuredContent, schema)

    @with_place_client
    async def test_perspective_detour_keeps_the_place_name_in_the_final_chart(self):
        """Der Umweg über die Perspektivfrage darf den Ortsnamen nicht verlieren."""
        first = await self.client.call_tool("calculate_chart", {"date": REFERENCE["date"],
            "time": REFERENCE["time"], "name": "Referenzperson", "place_query": "Wien",
            "perspective": "unknown"})
        self.assertEqual(first.structuredContent["status"], "needs_perspective")
        shown = first.structuredContent["input"]["place"]
        with patch("enki.app.astro.calculate", side_effect=engine_result):
            second = await self.client.call_tool("calculate_chart", {"date": REFERENCE["date"],
                "time": REFERENCE["time"], "name": "Referenzperson",
                "place_query": "Wien", "perspective": "self"})
        self.assertFalse(second.isError, second.content)
        self.assertEqual(second.structuredContent["status"], "calculated")
        self.assertEqual(second.structuredContent["input"]["place"], shown)
        self.assertEqual(second.structuredContent["perspective"], "self")

    @with_place_client
    async def test_coordinate_perspective_text_preserves_all_calculation_arguments(self):
        with patch("enki.app.astro.calculate") as engine:
            response = await self.client.call_tool("calculate_chart", {
                **REFERENCE, "fold": 1, "perspective": "unknown"})
            engine.assert_not_called()
        self.assertFalse(response.isError, response.content)
        text = response.content[0].text
        for expected in ("lat=48.2082", "lon=16.3738", "timezone=Europe/Vienna",
                         "node_mode=true", "fold=1"):
            self.assertIn(expected, text)
        self.assertIn("unverändert", text)
        self.assertNotIn("lat", response.structuredContent)
        self.assertNotIn("lon", response.structuredContent)
        self.assertNotIn("lat", response.structuredContent["input"])
        self.assertNotIn("lon", response.structuredContent["input"])

    @with_place_client
    async def test_qualified_query_keeps_clean_label_and_rejects_mismatched_country(self):
        base = {"date": REFERENCE["date"], "time": REFERENCE["time"]}
        query = {"place_query": "Wien, Österreich"}
        search = await self.client.call_tool("search_places", {"query": query["place_query"]})
        self.assertEqual([p["place_id"] for p in search.structuredContent["candidates"]], [2761369])
        with patch("enki.app.astro.calculate", side_effect=engine_result) as engine:
            first = await self.client.call_tool("calculate_chart", {**base, **query, "perspective": "unknown"})
            self.assertEqual(first.structuredContent["status"], "needs_perspective")
            engine.assert_not_called()
            self.assertEqual(first.structuredContent["input"]["place"], "Wien, Vienna, Austria (AT)")
            second = await self.client.call_tool("calculate_chart", {**base, **query, "perspective": "self"})
            self.assertFalse(second.isError, second.content)
            self.assertEqual(second.structuredContent["status"], "calculated")
            self.assertEqual(second.structuredContent["input"]["place"], first.structuredContent["input"]["place"])
            engine.assert_called_once()
            engine.reset_mock()
            wrong = await self.client.call_tool("calculate_chart", {
                **base, "place_query": "Wien, Deutschland", "perspective": "self"})
            self.assertEqual(wrong.structuredContent["status"], "needs_place_choice")
            self.assertEqual(wrong.structuredContent["candidates"], [])
            engine.assert_not_called()

    @with_place_client
    async def test_unknown_id_and_combined_locations_are_german_errors(self):
        base = {"date": REFERENCE["date"], "time": REFERENCE["time"]}
        cases = [({"place_id": 1}, "Unbekannte GeoNames-ID"),
                 ({"place_query": "Wien", "place_id": 2761369}, "Genau eine Ortsangabe"),
                 ({"place_id": 2761369, "lat": REFERENCE["lat"]}, "Genau eine Ortsangabe"),
                 ({"place_id": True}, "Ungültige Eingaben"),
                 ({"place_id": "2761369"}, "Ungültige Eingaben"),
                 ({"place_id": 0}, "Ungültige Eingaben"),
                 ({"lat": REFERENCE["lat"]}, "Genau eine Ortsangabe"),
                 ({}, "Genau eine Ortsangabe")]
        with patch("enki.app.astro.calculate") as engine:
            for location, message in cases:
                with self.subTest(location_fields=tuple(location)):
                    response = await self.client.call_tool("calculate_chart", {**base, **location})
                    self.assertTrue(response.isError)
                    self.assertIn(message, response.content[0].text)
            engine.assert_not_called()

    @with_place_client
    async def test_similar_candidates_require_choice_and_keep_place_id(self):
        search = await self.client.call_tool("search_places", {"query": "Wie"})
        self.assertIn("ähnliche Treffer", search.content[0].text)
        with patch("enki.app.astro.calculate") as engine:
            choice = await self.client.call_tool("calculate_chart", {
                "date": REFERENCE["date"], "time": REFERENCE["time"], "place_query": "Wie"})
            engine.assert_not_called()
        self.assertFalse(choice.isError)
        self.assertEqual(choice.structuredContent["status"], "needs_place_choice")
        self.assertEqual(choice.structuredContent["candidates"][0]["place_id"], 2761369)
        self.assertEqual(choice.structuredContent["candidates"][0]["match"], "similar")
        self.assertIn("nur ähnliche Treffer", choice.content[0].text)
        self.assertIn("place_id", choice.content[0].text)

    @with_place_client
    async def test_name_is_excluded_for_query_and_coordinates_too(self):
        locations = [{"place_query": "Wien"}, {k: REFERENCE[k] for k in ("lat", "lon", "timezone")}]
        for location in locations:
            with patch("enki.app.astro.calculate", side_effect=engine_result) as engine:
                response = await self.client.call_tool("calculate_chart", {"date": REFERENCE["date"],
                    "time": REFERENCE["time"], "name": "Referenzperson", "perspective": "self", **location})
            self.assertFalse(response.isError)
            self.assertNotIn("name", engine.call_args.args[0])
            self.assertNotIn("name", response.meta["chart"]["input"])
            self.assertEqual(response.structuredContent["input"]["name"], "Referenzperson")
