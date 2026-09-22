# SPDX-License-Identifier: AGPL-3.0-or-later
"""Vollständiger Leitfaden und Teil-Ausschnitte aus denselben Markdown-Quellen."""
from functools import lru_cache
from pathlib import Path
import re

ROOT = Path(__file__).parent


@lru_cache
def _sources():
    return tuple((ROOT / name).read_text("utf-8") for name in ("persona.md", "output.md", "knowledge.md"))


def full_guide(perspective="unknown"):
    address = {
        "self": "perspective=self: Eigenes Horoskop, Anrede du. Keine Anrede-Rückfrage.",
        "other": "perspective=other: Andere Person, dritte Person mit Namen. Keine Anrede-Rückfrage.",
        "unknown": "perspective=unknown: Einmal nach eigenem/fremdem Horoskop fragen, sofern aus der Nachricht nicht eindeutig.",
    }[perspective]
    return address + "\n\n" + "\n\n".join(_sources())


def chapter_guide(part):
    if part not in tuple("ABCDEFGHI"):
        raise ValueError("Teil muss einer der Buchstaben A bis I sein.")
    persona, output, knowledge = _sources()
    headings = list(re.finditer(r"^## \d+\. [^\n]*Teil ([A-I]) ·", output, re.MULTILINE))
    current = next(i for i, match in enumerate(headings) if match[1] == part)
    style_start = re.search(r"^## 15\.", output, re.MULTILINE).start()
    end = headings[current + 1].start() if current + 1 < len(headings) else style_start
    shared = output[:headings[0].start()]
    style = output[style_start:]
    return "\n\n".join((persona, shared, output[headings[current].start():end], style, knowledge))
