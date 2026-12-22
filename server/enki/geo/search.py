# SPDX-License-Identifier: AGPL-3.0-or-later
"""Offline-Suche mit deduplizierten Namen und Bevölkerungssortierung."""
from pathlib import Path
from contextlib import contextmanager
from functools import cached_property
import re
import sqlite3
import unicodedata


def normalize(value):
    return " ".join("".join(c for c in unicodedata.normalize("NFKD", value.casefold())
                            if not unicodedata.combining(c)).split())


# Deutsche/übliche Länderbezeichnungen, die nicht zuverlässig im englischen
# GeoNames-country_name stehen. ISO-Alpha-2 und die tatsächlichen Namen aus
# dem vorhandenen Index werden zusätzlich dynamisch unterstützt.
COUNTRY_ALIASES = {
    "osterreich": "AT", "oesterreich": "AT", "deutschland": "DE",
    "schweiz": "CH", "germany": "DE", "austria": "AT", "switzerland": "CH", "polen": "PL", "tschechien": "CZ",
    "tschechische republik": "CZ", "slowakei": "SK", "ungarn": "HU",
    "slowenien": "SI", "kroatien": "HR", "serbien": "RS",
    "bosnien und herzegowina": "BA", "italien": "IT", "frankreich": "FR",
    "spanien": "ES", "griechenland": "GR", "niederlande": "NL",
    "belgien": "BE", "luxemburg": "LU", "danemark": "DK",
    "daenemark": "DK", "schweden": "SE", "norwegen": "NO",
    "finnland": "FI", "irland": "IE", "grossbritannien": "GB",
    "vereinigtes konigreich": "GB", "vereinigtes koenigreich": "GB",
    "uk": "GB", "vereinigte staaten": "US", "usa": "US",
    "kanada": "CA", "mexiko": "MX", "brasilien": "BR",
    "argentinien": "AR", "australien": "AU", "neuseeland": "NZ",
    "turkei": "TR", "tuerkei": "TR", "russland": "RU",
    "rumanien": "RO", "rumaenien": "RO", "bulgarien": "BG",
    "litauen": "LT", "lettland": "LV", "estland": "EE",
    "indien": "IN", "sudafrika": "ZA", "suedafrika": "ZA",
    "agypten": "EG", "aegypten": "EG", "marokko": "MA",
}
# Die Zuordnung gilt nur für die passende Länderkennung, damit z. B. ein
# Bundeslandname nicht irrtümlich einen Ort in einem anderen Land auswählt.
REGION_ALIASES = {
    "wien": ("AT", "vienna"),
    "niederosterreich": ("AT", "lower austria"),
    "niederoesterreich": ("AT", "lower austria"),
    "oberosterreich": ("AT", "upper austria"),
    "oberoesterreich": ("AT", "upper austria"),
    "steiermark": ("AT", "styria"),
    "karnten": ("AT", "carinthia"),
    "kaernten": ("AT", "carinthia"),
    "tirol": ("AT", "tyrol"),
    "hessen": ("DE", "hesse"),
    "bayern": ("DE", "bavaria"),
    "sachsen": ("DE", "saxony"),
    "niedersachsen": ("DE", "lower saxony"),
    "nordrhein-westfalen": ("DE", "north rhine-westphalia"),
    "rheinland-pfalz": ("DE", "rhineland-palatinate"),
    "thuringen": ("DE", "thuringia"),
    "thueringen": ("DE", "thuringia"),
    "berlin": ("DE", "state of berlin"),
    "sachsen-anhalt": ("DE", "saxony-anhalt"),
    "baden-wurttemberg": ("DE", "baden-wurttemberg"),
    "luzern": ("CH", "lucerne"),
    "genf": ("CH", "geneva"),
    "zurich": ("CH", "zurich"),
    "basel-stadt": ("CH", "basel-city"),
    "graubunden": ("CH", "grisons"),
    "st. gallen": ("CH", "saint gallen"),
    "sankt gallen": ("CH", "saint gallen"),
    "tessin": ("CH", "ticino"),
    "wallis": ("CH", "valais"),
    "waadt": ("CH", "vaud"),
    "freiburg": ("CH", "fribourg"),
    "neuenburg": ("CH", "neuchatel"),
    "sudtirol": ("IT", "trentino-alto adige"),
}


def fold_umlauts(key):
    """Umschriebene Umlaute (ae, oe, ue) wie die Normalisierung (ä -> a) behandeln."""
    return key.replace("ae", "a").replace("oe", "o").replace("ue", "u")


def qualifier_filter(qualifiers):
    """Alle angegebenen Zusatzinformationen müssen zum Kandidaten passen."""
    clauses, params = [], []
    for value in qualifiers:
        key = normalize(value)
        folded = fold_umlauts(key)
        country = COUNTRY_ALIASES.get(key) or COUNTRY_ALIASES.get(folded)
        if country:
            clauses.append("p.country_code = ?")
            params.append(country)
        else:
            clause = ("enki_normalize(p.country_code) = ? OR "
                      "enki_normalize(p.country_name) IN (?, ?) OR enki_normalize(p.region) IN (?, ?)")
            values = [key, key, folded, key, folded]
            alias = REGION_ALIASES.get(key) or REGION_ALIASES.get(folded)
            if alias:
                code, region = alias
                clause += " OR (p.country_code = ? AND enki_normalize(p.region) = ?)"
                values += [code, region]
            clauses.append("(" + clause + ")")
            params.extend(values)
    return (" AND " + " AND ".join(clauses) if clauses else ""), params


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
        connection.create_function("enki_normalize", 1, normalize, deterministic=True)
        try:
            yield connection
        finally:
            connection.close()

    def verify(self):
        with self.connect() as db:
            if not db.execute("SELECT 1 FROM places LIMIT 1").fetchone():
                raise RuntimeError("Der Offline-Ortsindex ist leer.")
            db.execute("SELECT 1 FROM names_fts LIMIT 1").fetchone()

    @cached_property
    def country_tokens(self):
        # Nur bei qualifizierter Suche ohne Trennzeichen benötigt; einmal je
        # Index-Instanz aus den tatsächlich vorhandenen Ortsdaten lesen.
        with self.connect() as db:
            rows = db.execute("SELECT DISTINCT country_code, country_name FROM places")
            codes, names = set(), set(COUNTRY_ALIASES)
            for code, name in rows:
                codes.add(normalize(code))
                names.add(normalize(name))
            return codes, names

    @cached_property
    def region_tokens(self):
        with self.connect() as db:
            return {normalize(row[0]) for row in db.execute("SELECT DISTINCT region FROM places")}

    def _is_known_qualifier(self, value):
        codes, names = self.country_tokens
        keys = {normalize(value), fold_umlauts(normalize(value))}
        # Zweibuchstabige Angaben sind Länderkürzel und bleiben immer ein harter Filter.
        if re.fullmatch(r"[a-z]{2}", normalize(value)):
            return True
        return any(key in codes or key in names or key in REGION_ALIASES or key in self.region_tokens
                   for key in keys)

    def _query_parts(self, query):
        """Stadt und ausdrücklich angegebene Region/Land trennen."""
        raw = query.strip()
        # Beispiel: Wien, Vienna, Austria (AT) oder Wien (Österreich).
        # Klammern können auch Teil eines echten Ortsnamens sein, etwa
        # „Frankfurt (Oder)“. Ein vollständiger exakter Alias bleibt erhalten.
        if "," not in raw and raw.endswith(")") and self._exact_city(raw, (), 1):
            return raw, ()
        separated = re.sub(r"\s*\(([^()]+)\)\s*$", r", \1", raw)
        if "," in separated:
            city, *details = (part.strip() for part in separated.split(","))
            return city, tuple(detail for detail in details if detail)
        # Auch „Wien Österreich“ und „Wien AT“ erkennen, aber vorhandene
        # vollständige Ortsnamen (z. B. „Frankfurt am Main“) bevorzugen.
        tokens = raw.split()
        if len(tokens) > 1:
            codes, names = self.country_tokens
            for i in range(1, len(tokens)):
                suffix = " ".join(tokens[i:])
                key = normalize(suffix)
                if key in names or (suffix.isupper() and key in codes):
                    if self._exact_city(raw, (), 1):
                        return raw, ()
                    return " ".join(tokens[:i]), (suffix,)
        return raw, ()

    def _exact_city(self, city, qualifiers, limit):
        extra, params = qualifier_filter(qualifiers)
        with self.connect() as db:
            return [candidate(row, "exact") for row in db.execute(
                "SELECT p.* FROM places p WHERE p.id IN (SELECT place_id FROM names WHERE normalized=?) "
                + extra + " ORDER BY p.population DESC, p.id LIMIT ?",
                (normalize(city), *params, limit))]

    def city_part(self, query):
        """Nur die eingegebene Stadt für die Beschriftung zurückgeben."""
        return self._query_parts(query)[0]

    def exact(self, query, limit=8):
        city, qualifiers = self._query_parts(query)
        return self._exact_city(city, qualifiers, limit)

    def get_by_id(self, place_id):
        with self.connect() as db:
            row = db.execute("SELECT * FROM places WHERE id=?", (place_id,)).fetchone()
            return candidate(row, "exact") if row is not None else None

    def search(self, query, limit=8):
        exact = self.exact(query, limit)
        if len(exact) >= limit:
            return exact
        city, qualifiers = self._query_parts(query)
        tokens = re.findall(r"\w+", normalize(city))
        if not tokens:
            return exact
        expression = " AND ".join('"' + token + '"*' for token in tokens)
        extra, params = qualifier_filter(qualifiers)
        with self.connect() as db:
            rows = db.execute(
                "SELECT p.* FROM places p WHERE p.id IN "
                "(SELECT place_id FROM names_fts WHERE names_fts MATCH ?) "
                + extra + " ORDER BY p.population DESC, p.id LIMIT ?", (expression, *params, limit))
            seen = {row["place_id"] for row in exact}
            found = (exact + [candidate(row, "similar") for row in rows if row["id"] not in seen])[:limit]
        if not found and qualifiers:
            # Ein Zusatz, der weder Land noch Region im Index ist (z. B. „Frankfurt, Main“),
            # wird ignoriert. Widersprüchliche bekannte Angaben bleiben ein harter Filter.
            # resolve wählt aus diesen Treffern nie automatisch, sondern lässt bestätigen.
            known = tuple(q for q in qualifiers if self._is_known_qualifier(q))
            if len(known) < len(qualifiers):
                return self.search(", ".join((city, *known)), limit)
        return found

    def resolve(self, query):
        exact = self.exact(query)
        if len(exact) == 1 or (len(exact) > 1 and exact[0]["population"] > 0
                              and exact[1]["population"] < 50_000
                              and exact[0]["population"] >= 10 * exact[1]["population"]):
            return exact[0], exact[1:]
        return None, exact or self.search(query)
