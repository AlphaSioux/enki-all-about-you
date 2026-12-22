# SPDX-License-Identifier: AGPL-3.0-or-later
"""Explizite Ein- und Ausgabeverträge für Modell und Widget."""
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class OpenInput(Model):
    pass


class SearchInput(Model):
    query: str = Field(min_length=1, max_length=200, description="Ortsname, auch deutscher Alternativname, optional Region oder Land (z. B. Wien, Österreich).")
    limit: int = Field(default=8, ge=1, le=50, description="Maximale Anzahl der Kandidaten.")


class ChartInput(Model):
    name: str | None = Field(default=None, max_length=200, description="Optionaler Name für die Anzeige.")
    date: str = Field(description="Lokales Geburtsdatum YYYY-MM-DD.", pattern=r"^\d{4}-\d{2}-\d{2}$")
    time: str = Field(description="Lokale Geburtszeit HH:MM oder HH:MM:SS.", pattern=r"^\d{2}:\d{2}(:\d{2})?$")
    time_quality: Literal["exact", "approximate"] = "exact"
    place_query: str | None = Field(default=None, min_length=1, max_length=200,
        description="Ortsname zur Suche, optional Region oder Land. Genau eine Ortsangabe: place_query, place_id oder lat+lon+timezone.")
    place_id: int | None = Field(default=None, gt=0, le=2**63 - 1,
        description="GeoNames-ID eines gewählten Kandidaten. Alternativ zu place_query oder lat+lon+timezone.")
    lat: float | None = Field(default=None, ge=-90, le=90,
        description="Bestätigte geografische Breite; nur zusammen mit lon und timezone, ohne place_query/place_id.")
    lon: float | None = Field(default=None, ge=-180, le=180,
        description="Bestätigte geografische Länge; nur zusammen mit lat und timezone, ohne place_query/place_id.")
    timezone: str | None = Field(default=None, min_length=1, max_length=100,
        description="Bestätigte IANA-Zeitzone; nur zusammen mit lat und lon, ohne place_query/place_id.")
    fold: Literal[0, 1] | None = None
    node_mode: Literal["true", "mean"] = "true"
    perspective: Literal["unknown", "self", "other"] = "unknown"

    @field_validator("fold", mode="before")
    @classmethod
    def integer_fold(cls, value):
        if value is not None and type(value) is not int:
            raise ValueError("fold muss 0 oder 1 sein.")
        return value

    @model_validator(mode="after")
    def location_choice(self):
        coordinates = (self.lat, self.lon, self.timezone)
        has_coordinates = any(v is not None for v in coordinates)
        choices = sum((self.place_query is not None, self.place_id is not None, has_coordinates))
        if choices != 1 or (has_coordinates and any(v is None for v in coordinates)):
            raise ValueError("Genau eine Ortsangabe nötig: place_query, place_id oder lat, lon und timezone zusammen.")
        return self


Part = Literal["A", "B", "C", "D", "E", "F", "G", "H", "I"]


class ChapterInput(Model):
    part: Part


class MenuInput(Model):
    just_written: Part | None = Field(default=None, description="Gerade fertig geschriebener Teil.")
    written: list[Part] = Field(default_factory=list, max_length=9, description="Alle bisher geschriebenen Teile, falls bekannt.")
    name: str | None = Field(default=None, max_length=200, description="Anzeigename wie im Horoskop.")
    perspective: Literal["unknown", "self", "other"] = "unknown"


class Place(Model):
    place_id: int
    match: Literal["exact", "similar"]
    name: str
    region: str
    country_code: str
    country_name: str
    lat: float
    lon: float
    timezone: str
    population: int


class OpenOutput(Model):
    status: Literal["empty"] = "empty"


class SearchOutput(Model):
    candidates: list[Place]


class Position(Model):
    sign: str
    display: str


class Planet(Position):
    house: int
    retrograde: bool


class Aspect(Model):
    a: str
    b: str
    aspect: str
    orb_deg: float


class InputSummary(Model):
    name: str | None
    date: str
    time: str
    time_quality: str
    place: str
    timezone: str
    utc: str
    assumption: str | None
    discarded_alternatives: list[Place]


class PerspectiveInputSummary(Model):
    name: str | None
    date: str
    time: str
    time_quality: Literal["exact", "approximate"]
    place: str
    timezone: str


class ChartOutput(Model):
    status: Literal["calculated"] = "calculated"
    input: InputSummary
    perspective: Literal["unknown", "self", "other"]
    planets: dict[str, Planet]
    axes: dict[str, Position]
    cusps: list[Position]
    aspects: list[Aspect]
    warnings: list[str]


class ChoiceOutput(Model):
    status: Literal["needs_place_choice"] = "needs_place_choice"
    candidates: list[Place]
    perspective: Literal["unknown", "self", "other"]


class PerspectiveOutput(Model):
    status: Literal["needs_perspective"] = "needs_perspective"
    input: PerspectiveInputSummary
    place_id: int | None
    perspective: Literal["unknown", "self", "other"]


class ChapterOutput(Model):
    part: str
    guide: str


class MenuOutput(Model):
    status: Literal["chapter_menu"] = "chapter_menu"
    perspective: Literal["unknown", "self", "other"]
    name: str | None
    written: list[Part]
    remaining: list[Part]
