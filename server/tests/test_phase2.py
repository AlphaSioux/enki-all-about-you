# SPDX-License-Identifier: AGPL-3.0-or-later
"""Phase 2: deutscher Ortsname, vollständige Aspektliste, Widget-Auslieferung."""
from dataclasses import replace
import unittest
from unittest.mock import patch

from mcp.shared.memory import create_connected_server_and_client_session
from enki.app import SKY_URI, UI_URI, create_mcp
from tests.support import REFERENCE, scratch_dir, test_config
from tests.test_place_contracts import engine_result, with_place_client

ASPECT_TYPES = ["Konjunktion", "Sextil", "Quadrat", "Trigon", "Quinkunx", "Opposition"]


def many_aspects(payload):
    result = engine_result(payload)
    # 30 Aspekte, die engsten zuerst – wie im Rechenkern. Die harmonischen liegen bewusst am Ende.
    result["aspects"] = [{"a": f"P{i}", "b": f"Q{i}", "aspect": ASPECT_TYPES[i % 6] if i < 24 else "Trigon",
                          "orb_deg": i / 10, "angle": 0} for i in range(30)]
    return result


class Phase2Tests(unittest.IsolatedAsyncioTestCase):
    @with_place_client
    async def test_alternate_name_is_shown_as_typed(self):
        with patch("enki.app.astro.calculate", side_effect=engine_result):
            response = await self.client.call_tool("calculate_chart", {
                "date": REFERENCE["date"], "time": REFERENCE["time"], "place_query": "wien"})
        self.assertFalse(response.isError, response.content)
        self.assertEqual(response.structuredContent["input"]["place"], "Wien, Vienna, Austria (AT)")

    @with_place_client
    async def test_all_aspects_reach_model_and_widget(self):
        with patch("enki.app.astro.calculate", side_effect=many_aspects):
            response = await self.client.call_tool("calculate_chart", {
                "date": REFERENCE["date"], "time": REFERENCE["time"], "place_query": "Wien"})
        self.assertFalse(response.isError, response.content)
        aspects = response.structuredContent["aspects"]
        self.assertEqual(len(aspects), 30)
        self.assertIn("Trigon", {a["aspect"] for a in aspects[24:]})
        text = response.content[0].text
        self.assertIn("P29 Trigon Q29", text)
        self.assertIn("Wiederhole die Datentabelle nicht im Chat", text)
        # Kapitelweiser Ablauf: nach der Berechnung keine Analyse, erst nach Kapitelwahl.
        self.assertTrue(text.startswith("# ABLAUF JETZT"))
        self.assertIn("Schreibe jetzt KEINE Analyse", text)

    async def test_chapter_menu_tracks_progress_per_session(self):
        with scratch_dir():
            async with create_connected_server_and_client_session(create_mcp(test_config())) as client:
                await client.call_tool("get_chapter_guide", {"part": "B"})
                menu = await client.call_tool("show_chapter_menu", {"just_written": "C", "name": "Referenz", "perspective": "self"})
                data = menu.structuredContent
                self.assertEqual(data["status"], "chapter_menu")
                # Ohne Sitzungs-ID zählt nur, was das Modell meldet; mit ID kämen frühere Kapitel dazu.
                self.assertIn("C", data["written"])
                self.assertNotIn("C", data["remaining"])
                self.assertEqual(len(data["written"]) + len(data["remaining"]), 9)
                self.assertIn("Kapitelauswahl angezeigt", menu.content[0].text)

    @with_place_client
    async def test_sky_tool_returns_chart_without_guide(self):
        with patch("enki.app.astro.calculate", side_effect=engine_result):
            response = await self.client.call_tool("open_sky_3d", {
                "date": REFERENCE["date"], "time": REFERENCE["time"], "place_query": "Wien", "perspective": "self"})
        self.assertFalse(response.isError, response.content)
        self.assertEqual(response.structuredContent["status"], "calculated")
        text = response.content[0].text
        self.assertIn("3D-Ansicht", text)
        self.assertNotIn("HERZLICH-KLAR", text)  # kein vollständiger Leitfaden
        self.assertIn("chart", response.meta)

    async def test_sky_resource_is_served_and_linked(self):
        with scratch_dir() as folder:
            sky = folder / "enki-sky.html"
            sky.write_text("<!doctype html><title>Enki 3D Test</title>", "utf-8")
            config = replace(test_config(), sky_path=sky)
            async with create_connected_server_and_client_session(create_mcp(config)) as client:
                tools = {t.name: t for t in (await client.list_tools()).tools}
                uri = tools["open_sky_3d"].meta["ui"]["resourceUri"]
                self.assertEqual(uri, SKY_URI)
                resource = await client.read_resource(SKY_URI)
                listing = await client.list_resources()
        self.assertIn("Enki 3D Test", resource.contents[0].text)
        self.assertIn(SKY_URI, [str(r.uri) for r in listing.resources])

    async def test_tool_descriptions_follow_chapter_flow(self):
        with scratch_dir():
            async with create_connected_server_and_client_session(create_mcp(test_config())) as client:
                tools = {t.name: t for t in (await client.list_tools()).tools}
        self.assertIn("KEINE Analyse", tools["calculate_chart"].description)
        self.assertIn("sobald der Nutzer ein Kapitel wählt", tools["get_chapter_guide"].description)

    async def test_built_widget_is_served_when_present(self):
        with scratch_dir() as folder:
            widget = folder / "enki-widget.html"
            widget.write_text("<!doctype html><title>Enki Testwidget</title>", "utf-8")
            config = replace(test_config(), widget_path=widget)
            async with create_connected_server_and_client_session(create_mcp(config)) as client:
                resource = await client.read_resource(UI_URI)
        self.assertIn("Enki Testwidget", resource.contents[0].text)
        self.assertRegex(UI_URI, r"^ui://enki/app-v\d+\.html$")

    async def test_placeholder_when_widget_missing(self):
        with scratch_dir() as folder:
            config = replace(test_config(), widget_path=folder / "fehlt.html")
            async with create_connected_server_and_client_session(create_mcp(config)) as client:
                resource = await client.read_resource(UI_URI)
        self.assertIn("Enki", resource.contents[0].text)
