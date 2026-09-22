# SPDX-License-Identifier: AGPL-3.0-or-later
"""Offline-Suche mit deduplizierten Namen und Bevölkerungssortierung."""
from pathlib import Path
from contextlib import contextmanager
import re
import sqlite3
import unicodedata


def normalize(value):
    return " ".join("".join(c for c in unicodedata.normalize("NFKD", value.casefold())
                            if not unicodedata.combining(c)).split())


def candidate(row, match):
    result = dict(row)
    result["place_id"] = result.pop("id")
    result["match"] = match
    return result


class PlaceIndex:
    def __init__(self, path):
        self.path = Path(path).resolve()

    @contextmanager
    def connect(self):
        connection = sqlite3.connect(self.path.as_uri() + "?mode=ro", uri=True)
        connection.row_factory = sqlite3.Row
        try:
            yield connection
        finally:
            connection.close()

    def verify(self):
        with self.connect() as db:
            if not db.execute("SELECT 1 FROM places LIMIT 1").fetchone():
                raise RuntimeError("Der Offline-Ortsindex ist leer.")
            db.execute("SELECT 1 FROM names_fts LIMIT 1").fetchone()

    def exact(self, query, limit=8):
        with self.connect() as db:
            return [candidate(row, "exact") for row in db.execute(
                "SELECT p.* FROM places p WHERE p.id IN (SELECT place_id FROM names WHERE normalized=?) "
                "ORDER BY p.population DESC, p.id LIMIT ?", (normalize(query), limit))]

    def get_by_id(self, place_id):
        with self.connect() as db:
            row = db.execute("SELECT * FROM places WHERE id=?", (place_id,)).fetchone()
            return candidate(row, "exact") if row is not None else None

    def search(self, query, limit=8):
        exact = self.exact(query, limit)
        if len(exact) >= limit:
            return exact
        tokens = re.findall(r"\w+", normalize(query))
        if not tokens:
            return exact
        expression = " AND ".join('"' + token + '"*' for token in tokens)
        with self.connect() as db:
            rows = db.execute(
                "SELECT p.* FROM places p WHERE p.id IN "
                "(SELECT place_id FROM names_fts WHERE names_fts MATCH ?) "
                "ORDER BY p.population DESC, p.id LIMIT ?", (expression, limit))
            seen = {row["place_id"] for row in exact}
            return (exact + [candidate(row, "similar") for row in rows if row["id"] not in seen])[:limit]

    def resolve(self, query):
        exact = self.exact(query)
        if len(exact) == 1 or (len(exact) > 1 and exact[0]["population"] > 0
                              and exact[1]["population"] < 50_000
                              and exact[0]["population"] >= 10 * exact[1]["population"]):
            return exact[0], exact[1:]
        return None, exact or self.search(query)
