# SPDX-License-Identifier: AGPL-3.0-or-later
import os
from contextlib import contextmanager
from pathlib import Path
import shutil
import tempfile
import uuid
from enki.config import Config

ROOT = Path(__file__).resolve().parents[2]
REFERENCE = {"date": "1988-09-06", "time": "14:30", "timezone": "Europe/Vienna",
             "lat": 48.2082, "lon": 16.3738, "time_quality": "exact", "node_mode": "true"}


def test_config():
    return Config("test-only-secret-with-24-characters",
        Path(os.environ.get("ENKI_EPHE_PATH", str(ROOT / "vorlage/engine/seph"))),
        Path(os.environ.get("ENKI_EPHE_MANIFEST", str(ROOT / "vorlage/engine/dependencies.sha256.json"))),
        Path(os.environ.get("ENKI_GEO_PATH", str(ROOT / "data/geo/places.sqlite"))))


# pytest darf diese Hilfsfunktion nicht als Test sammeln.
test_config.__test__ = False


@contextmanager
def scratch_dir():
    # Normale vererbte ACLs: Python-mkdtemp mit Modus 0700 sperrt Windows-Sandbox-Gruppen aus.
    base = Path(tempfile.gettempdir()).resolve()
    directory = base / ("enki-test-" + uuid.uuid4().hex)
    directory.mkdir()
    try:
        yield directory
    finally:
        target = directory.resolve()
        if target.parent != base or not target.name.startswith("enki-test-"):
            raise RuntimeError("Unerwarteter temporärer Testpfad; keine Bereinigung.")
        shutil.rmtree(target)
