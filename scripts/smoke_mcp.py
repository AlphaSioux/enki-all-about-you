# SPDX-License-Identifier: AGPL-3.0-or-later
"""Echter Streamable-HTTP-Rauchtest ohne Ausgabe personenbezogener Daten/Secrets."""
import asyncio
import logging
import os
import sys
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client


async def smoke(*, http_client=None):
    # Der SDK-Transport protokolliert auch Fehler bei Notifications samt URL.
    # Vor Clientstart global sperren, einschließlich bereits eingerichteter Handler.
    logging.disable(sys.maxsize)
    secret = os.environ["ENKI_URL_SECRET"]
    async with streamable_http_client("http://localhost:8000/mcp/" + secret, http_client=http_client) as (read, write, _):
        async with ClientSession(read, write) as client:
            await client.initialize()
            tools = await client.list_tools()
            names = {tool.name for tool in tools.tools}
            assert names == {"enki_open", "search_places", "calculate_chart", "open_sky_3d", "get_chapter_guide", "show_chapter_menu"}
            print("Tools:", ", ".join(sorted(names)))
            output = await client.call_tool("calculate_chart", {"date": "1988-09-06", "time": "14:30",
                "lat": 48.2082, "lon": 16.3738, "timezone": "Europe/Vienna", "perspective": "self"})
            assert not output.isError, "Berechnung meldet einen Tool-Fehler."
            sun = output.structuredContent["planets"]["Sonne"]
            assert sun["sign"] == "Jungfrau" and sun["display"] == "14°07′"
            print("Referenzprüfung: Sonne 14°07′ Jungfrau – bestanden.")


def main(*, http_client=None):
    logging.disable(sys.maxsize)
    try:
        asyncio.run(smoke(http_client=http_client))
    except Exception:
        # Keine Exception-Texte oder Tracebacks: sie können die vollständige URL enthalten.
        print("MCP-Rauchtest fehlgeschlagen; Serverstart, Verbindung und Tool-Vertrag prüfen.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
