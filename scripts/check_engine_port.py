# SPDX-License-Identifier: AGPL-3.0-or-later
"""Prüft die vollständige Rechenlogik gegen die unveränderte Vorlage per AST."""
import ast
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def check():
    original = ast.parse((ROOT / "vorlage/engine/astro_engine.py").read_text("utf-8"))
    port = ast.parse((ROOT / "server/enki/engine/astro.py").read_text("utf-8"))
    originals = {node.name: node for node in original.body if isinstance(node, ast.FunctionDef)}
    ports = {node.name: node for node in port.body if isinstance(node, ast.FunctionDef)}
    for name in ("separation", "zodiac", "local_to_utc", "house_for", "orb_limit", "aspects", "report_text"):
        assert ast.dump(originals[name]) == ast.dump(ports[name]), f"Abweichung in {name}"
    expected = originals["calculate"]
    expected.name = "_calculate"
    # Ausschließlich die serverbedingten Metadaten-Anpassungen normalisieren.
    expected.body = [ast.parse("runtime = runtime_info()").body[0], *expected.body[2:]]
    for node in ast.walk(expected):
        if isinstance(node, ast.Constant) and node.value == (
            "Ephemeriden aus Nutzer-ZIP übernommen; zugrunde liegende JPL-Version nicht verifiziert."
        ):
            node.value = "Ephemeriden beim Serverstart per SHA-256 geprüft; zugrunde liegende JPL-Version nicht verifiziert."
        if isinstance(node, ast.Dict):
            for i, key in enumerate(node.keys):
                if isinstance(key, ast.Constant) and key.value == "ephemeris_sha256":
                    node.values[i] = ast.parse("ephemeris_hashes()", mode="eval").body
    assert ast.dump(expected) == ast.dump(ports["_calculate"]), "Abweichung in calculate"
    print("AST-Vergleich bestanden: Rechenlogik und sieben Hilfsfunktionen unverändert.")


if __name__ == "__main__":
    check()
