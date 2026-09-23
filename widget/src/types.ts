// SPDX-License-Identifier: AGPL-3.0-or-later
// Verträge spiegeln server/enki/schemas.py (structuredContent) und _meta.chart.

export type Perspective = "unknown" | "self" | "other";

export interface Place {
  place_id: number;
  match: "exact" | "similar";
  name: string;
  region: string;
  country_code: string;
  country_name: string;
  lat: number;
  lon: number;
  timezone: string;
  population: number;
}

export interface Position { sign: string; display: string }
export interface Planet extends Position { house: number; retrograde: boolean }
export interface Aspect { a: string; b: string; aspect: string; orb_deg: number }

export interface ChartOutput {
  status: "calculated";
  input: {
    name: string | null; date: string; time: string; time_quality: string;
    place: string; timezone: string; utc: string; assumption: string | null;
    discarded_alternatives: Place[];
  };
  perspective: Perspective;
  planets: Record<string, Planet>;
  axes: Record<string, Position>;
  cusps: Position[];
  aspects: Aspect[];
  warnings: string[];
}

export interface ChoiceOutput { status: "needs_place_choice"; candidates: Place[]; perspective: Perspective }
export interface PerspectiveOutput {
  status: "needs_perspective";
  input: {
    name: string | null; date: string; time: string; time_quality: "exact" | "approximate";
    place: string; timezone: string;
  };
  place_id: number | null;
  perspective: Perspective;
}
export interface EmptyOutput { status: "empty" }

export interface MenuOutput {
  status: "chapter_menu";
  perspective: Perspective;
  name: string | null;
  written: string[];
  remaining: string[];
}

export type ToolOutput = ChartOutput | ChoiceOutput | PerspectiveOutput | EmptyOutput | MenuOutput;

/** Vollständiges Rechenergebnis aus _meta.chart (nur Felder, die das Widget nutzt). */
export interface FullChart {
  planets: Record<string, { longitude: number; latitude?: number; house: number; retrograde: boolean }>;
  cusps: number[];
  axes: Record<string, { longitude: number }>;
  aspects: Aspect[];
  /** Zeitpunkt und Ort der Geburt aus dem Rechenergebnis. */
  jd_ut1?: number;
  input?: { lat?: number; lon?: number };
}

export type Theme = "light" | "dark";
export type Direction = "kosmos" | "tagebuch" | "abzu";
