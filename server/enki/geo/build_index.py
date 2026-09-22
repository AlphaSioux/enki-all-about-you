# SPDX-License-Identifier: AGPL-3.0-or-later
"""Nur Build-Zeit: GeoNames beziehen, Herkunft dokumentieren, SQLite-FTS5 erstellen."""
import argparse
from contextlib import closing
from datetime import datetime, timezone
import hashlib
import io
import json
from pathlib import Path
import sqlite3
from urllib.request import urlopen
import zipfile

from .search import normalize

BASE_URL = "https://download.geonames.org/export/dump/"
FILES = ("cities500.zip", "admin1CodesASCII.txt", "countryInfo.txt")


def build_index(raw_dir, output):
    raw_dir, output = Path(raw_dir), Path(output)
    countries = {}
    for line in (raw_dir / "countryInfo.txt").read_text("utf-8-sig").splitlines():
        if line and not line.startswith("#"):
            fields = line.split("\t")
            countries[fields[0]] = fields[4]
    regions = {}
    for line in (raw_dir / "admin1CodesASCII.txt").read_text("utf-8").splitlines():
        fields = line.split("\t")
        regions[fields[0]] = fields[1]
    output.parent.mkdir(parents=True, exist_ok=True)
    # Exklusive Erstellung: kein vorhandener Index wird versehentlich überschrieben.
    with output.open("xb"):
        pass
    with closing(sqlite3.connect(output)) as db, db:
        db.executescript("""
            CREATE TABLE places (id INTEGER PRIMARY KEY, name TEXT NOT NULL, region TEXT NOT NULL,
                country_code TEXT NOT NULL, country_name TEXT NOT NULL, lat REAL NOT NULL,
                lon REAL NOT NULL, timezone TEXT NOT NULL, population INTEGER NOT NULL);
            CREATE TABLE names (normalized TEXT NOT NULL, place_id INTEGER NOT NULL,
                PRIMARY KEY(normalized, place_id)) WITHOUT ROWID;
            CREATE VIRTUAL TABLE names_fts USING fts5(normalized, place_id UNINDEXED,
                tokenize='unicode61 remove_diacritics 2');
        """)
        with zipfile.ZipFile(raw_dir / "cities500.zip") as archive:
            with archive.open("cities500.txt") as source:
                for line in io.TextIOWrapper(source, encoding="utf-8"):
                    f = line.rstrip("\n").split("\t")
                    city_id = int(f[0])
                    db.execute("INSERT INTO places VALUES (?,?,?,?,?,?,?,?,?)", (
                        city_id, f[1], regions.get(f[8] + "." + f[10], ""), f[8],
                        countries[f[8]], float(f[4]), float(f[5]), f[17], int(f[14] or 0)))
                    names = {normalize(name) for name in [f[1], f[2], *f[3].split(",")] if name.strip()}
                    db.executemany("INSERT INTO names VALUES (?,?)", [(n, city_id) for n in names])
        db.execute("INSERT INTO names_fts(normalized, place_id) SELECT normalized, place_id FROM names")
        db.execute("INSERT INTO names_fts(names_fts) VALUES ('optimize')")


def download_and_build(destination):
    destination = Path(destination)
    raw_dir = destination / "raw"
    raw_dir.mkdir(parents=True, exist_ok=True)
    provenance = {"source": BASE_URL, "license": "CC BY 4.0", "files": {}}
    for filename in FILES:
        digest = hashlib.sha256()
        with urlopen(BASE_URL + filename, timeout=120) as response, (raw_dir / filename).open("wb") as out:
            while chunk := response.read(1024 * 1024):
                digest.update(chunk)
                out.write(chunk)
        provenance["files"][filename] = {"sha256": digest.hexdigest(),
            "downloaded_at": datetime.now(timezone.utc).isoformat()}
    (destination / "provenance.json").write_text(json.dumps(provenance, indent=2) + "\n", "utf-8")
    build_index(raw_dir, destination / "places.sqlite")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Offline-Ortsindex aus GeoNames erstellen.")
    parser.add_argument("destination", type=Path)
    download_and_build(parser.parse_args().destination)
