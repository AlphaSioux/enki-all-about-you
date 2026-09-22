# SPDX-License-Identifier: AGPL-3.0-or-later
"""Einmalige Integritätsprüfung; sämtliche Swiss-Ephemeris-Zugriffe sind serialisiert."""
import hashlib
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import platform
from threading import Lock

LOCK = Lock()
_worker = ThreadPoolExecutor(max_workers=1, thread_name_prefix="enki-ephemeris")
_runtime = None
_hashes = None
_paths = None


def verify_files(ephe_path, manifest_path):
    manifest = json.loads(Path(manifest_path).read_text("utf-8"))
    entries = {key: value for key, value in manifest.items() if key.startswith("seph/")}
    required = {"seph/sepl_18.se1", "seph/semo_18.se1", "seph/seas_18.se1", "seph/sefstars.txt"}
    if not required.issubset(entries):
        raise RuntimeError("Ephemeriden-Prüfmanifest ist unvollständig.")
    hashes = {}
    for relative, expected in entries.items():
        path = Path(ephe_path) / Path(relative).name
        if not path.is_file():
            raise RuntimeError(f"Benötigte Datei fehlt: {relative}")
        actual = hashlib.sha256(path.read_bytes()).hexdigest()
        if actual != expected:
            raise RuntimeError(f"Dateiprüfung fehlgeschlagen: {relative}")
        hashes[path.name] = actual
    return hashes


def run_on_worker(function, *args):
    # Linux-Swiss-Ephemeris kann TLS verwenden. Initialisierung und Berechnungen
    # müssen deshalb neben dem gemeinsamen Lock auch denselben Thread verwenden.
    return _worker.submit(function, *args).result()


def initialize(ephe_path, manifest_path):
    return run_on_worker(_initialize, ephe_path, manifest_path)


def _initialize(ephe_path, manifest_path):
    global _runtime, _hashes, _paths
    paths = (Path(ephe_path).resolve(), Path(manifest_path).resolve())
    with LOCK:
        if _runtime is not None:
            if paths != _paths:
                raise RuntimeError("Ephemeriden wurden bereits mit anderer Konfiguration initialisiert.")
            return dict(_runtime)
        hashes = verify_files(*paths)
        import swisseph as swe
        swe.set_ephe_path(str(paths[0]))
        for body in (swe.SUN, swe.MOON, swe.CHIRON):
            _, returned = swe.calc_ut(2451545.0, body, swe.FLG_SWIEPH | swe.FLG_SPEED)
            if not returned & swe.FLG_SWIEPH or returned & swe.FLG_MOSEPH:
                raise RuntimeError("Ephemeriden-Dateien wurden nicht verwendet; kein stiller Ersatz erlaubt.")
        _runtime = {"python": platform.python_version(), "swisseph": swe.version,
                    "ephemeris_test": "SWIEPH: Sun, Moon, Chiron", "offline": True}
        _hashes, _paths = hashes, paths
        return dict(_runtime)


def runtime_info():
    if _runtime is None:
        raise RuntimeError("Rechenkern wurde nicht beim Serverstart initialisiert.")
    return dict(_runtime)


def ephemeris_hashes():
    return dict(_hashes or {})
