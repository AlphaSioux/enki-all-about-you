# SPDX-License-Identifier: AGPL-3.0-or-later
"""Phase 2: deutscher Ortsname, vollständige Aspektliste, Widget-Auslieferung."""
from dataclasses import replace
import unittest
from unittest.mock import patch

from mcp.shared.memory import create_connected_server_and_client_session
from enki.app import UI_URI, create_mcp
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
                "date": REFERENCE["date"], "time": REFERENCE["time"], "place_query": "wien",
                "perspective": "self"})
        self.assertFalse(response.isError, response.content)
        self.assertEqual(response.structuredContent["input"]["place"], "Wien, Vienna, Austria (AT)")

    @with_place_client
    async def test_all_aspects_reach_model_and_widget(self):
        with patch("enki.app.astro.calculate", side_effect=many_aspects):
            response = await self.client.call_tool("calculate_chart", {
                "date": REFERENCE["date"], "time": REFERENCE["time"], "place_query": "Wien",
                "perspective": "self"})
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

    async def test_chapter_menu_uses_only_reported_progress(self):
        with scratch_dir():
            async with create_connected_server_and_client_session(create_mcp(test_config())) as client:
                await client.call_tool("get_chapter_guide", {"part": "B"},
                                       meta={"openai/session": "gespraech-1"})
                menu = await client.call_tool("show_chapter_menu",
                                              {"just_written": "C", "written": ["A"], "name": "Referenz", "perspective": "self"},
                                              meta={"openai/session": "gespraech-1"})
                data = menu.structuredContent
                self.assertEqual(data["status"], "chapter_menu")
                # Kein Serverspeicher: B wurde nur abgerufen, nicht gemeldet, und zählt deshalb nicht.
                self.assertEqual(data["written"], ["A", "C"])
                self.assertEqual(data["remaining"], list("BDEFGHI"))
                self.assertIn("Kapitelauswahl angezeigt", menu.content[0].text)

    async def test_widget_domain_is_declared_when_configured(self):
        with scratch_dir():
            config = replace(test_config(), widget_domain="https://enki.example.org")
            async with create_connected_server_and_client_session(create_mcp(config)) as client:
                meta = (await client.read_resource(UI_URI)).contents[0].meta
        self.assertEqual(meta["ui"]["domain"], "https://enki.example.org")
        self.assertEqual(meta["openai/widgetDomain"], "https://enki.example.org")
        self.assertEqual(meta["ui"]["csp"], {"connectDomains": [], "resourceDomains": []})

    async def test_widget_domain_is_omitted_without_configuration(self):
        with scratch_dir():
            async with create_connected_server_and_client_session(create_mcp(test_config())) as client:
                meta = (await client.read_resource(UI_URI)).contents[0].meta
        self.assertNotIn("domain", meta["ui"])
        self.assertNotIn("openai/widgetDomain", meta)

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
