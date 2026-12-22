# SPDX-License-Identifier: AGPL-3.0-or-later
import json
import unittest
from functools import wraps
from unittest.mock import patch

import jsonschema
from mcp.shared.memory import create_connected_server_and_client_session

from enki.app import UI_URI, UI_MIME, create_mcp
from enki.guidance.builder import full_guide
from tests.support import REFERENCE, test_config


def with_client(method):
    @wraps(method)
    async def run(self):
        async with create_connected_server_and_client_session(create_mcp(test_config())) as client:
            self.client = client
            await method(self)
    return run


class ContractTests(unittest.IsolatedAsyncioTestCase):

    @with_client
    async def test_tool_contracts_and_resource(self):
        result = await self.client.list_tools()
        tools = {tool.name: tool for tool in result.tools}
        self.assertEqual(set(tools), {"enki_open", "search_places", "calculate_chart", "get_chapter_guide", "show_chapter_menu"})
        for tool in tools.values():
            # Kein Tool speichert oder sendet etwas: alle ehrlich nur lesend.
            self.assertIs(tool.annotations.readOnlyHint, True)
            self.assertFalse(tool.annotations.openWorldHint)
            self.assertFalse(tool.annotations.destructiveHint)
            self.assertIsNotNone(tool.outputSchema)
            jsonschema.Draft202012Validator.check_schema(tool.inputSchema)
            jsonschema.Draft202012Validator.check_schema(tool.outputSchema)
            for key in ("openai/toolInvocation/invoking", "openai/toolInvocation/invoked"):
                self.assertLessEqual(len(tool.meta[key]), 64)
        for name in ("enki_open", "calculate_chart", "show_chapter_menu"):
            self.assertEqual(tools[name].meta["ui"]["resourceUri"], UI_URI)
            self.assertEqual(tools[name].meta["openai/outputTemplate"], UI_URI)
        self.assertTrue(tools["search_places"].meta["openai/widgetAccessible"])
        chart_schema = tools["calculate_chart"].inputSchema
        for combinator in ("oneOf", "anyOf", "allOf"):
            self.assertNotIn(combinator, chart_schema)
        for field in ("place_query", "place_id", "lat", "lon", "timezone"):
            self.assertNotIn(field, chart_schema.get("required", []))
            self.assertIn("description", chart_schema["properties"][field])
        opened = await self.client.call_tool("enki_open", {})
        self.assertEqual(opened.structuredContent, {"status": "empty"})
        jsonschema.validate(opened.structuredContent, tools["enki_open"].outputSchema)
        resource = await self.client.read_resource(UI_URI)
        self.assertEqual(resource.contents[0].mimeType, UI_MIME)
        self.assertIn("ui/notifications/tool-result", resource.contents[0].text)
        self.assertEqual(resource.contents[0].meta["ui"]["csp"], {"connectDomains": [], "resourceDomains": []})
        listing = await self.client.list_resources()
        self.assertEqual(listing.resources[0].mimeType, UI_MIME)

    @with_client
    async def test_german_validation_errors(self):
        cases = [({}, "Ungültige Eingaben"), ({**REFERENCE, "date": "1988-99-06"}, "Ungültiges Datum"),
            ({**REFERENCE, "time": "99:30"}, "Ungültiges Datum"),
            ({**REFERENCE, "time_quality": "unknown"}, "Ungültige Eingaben"),
            ({**REFERENCE, "lat": True}, "Ungültige Eingaben"),
            ({**REFERENCE, "fold": True}, "Ungültige Eingaben"),
            ({**REFERENCE, "place_id": 2761369}, "Genau eine Ortsangabe"),
            ({**REFERENCE, "place_query": "Wien"}, "Ungültige Eingaben")]
        for arguments, expected in cases:
            with self.subTest(expected=expected):
                response = await self.client.call_tool("calculate_chart", arguments)
                self.assertTrue(response.isError)
                self.assertIn(expected, response.content[0].text)
                self.assertNotIn("Traceback", response.content[0].text)
        response = await self.client.call_tool("get_chapter_guide", {"part": "J"})
        self.assertTrue(response.isError)

    @with_client
    async def test_chapter_output_schema(self):
        tools = {tool.name: tool for tool in (await self.client.list_tools()).tools}
        response = await self.client.call_tool("get_chapter_guide", {"part": "I"})
        self.assertFalse(response.isError)
        self.assertIn("Teil I", response.structuredContent["guide"])
        jsonschema.validate(response.structuredContent, tools["get_chapter_guide"].outputSchema)

    @with_client
    async def test_subject_presence_only(self):
        with self.assertLogs("enki.subject", "INFO") as captured:
            await self.client.call_tool("enki_open", {}, meta={"openai/subject": "test-sensitive-subject"})
            await self.client.call_tool("enki_open", {})
        self.assertEqual(len(captured.output), 2)
        self.assertIn("vorhanden: ja", captured.output[0])
        self.assertIn("vorhanden: nein", captured.output[1])
        self.assertNotIn("test-sensitive-subject", "".join(captured.output))

    @with_client
    async def test_unexpected_error_is_sanitized(self):
        with patch("enki.app.astro.calculate", side_effect=RuntimeError("private engine failure")):
            response = await self.client.call_tool("calculate_chart", {**REFERENCE, "perspective": "self"})
        self.assertTrue(response.isError)
        self.assertIn("Keine Ersatzberechnung", response.content[0].text)
        self.assertNotIn("private engine failure", response.content[0].text)
