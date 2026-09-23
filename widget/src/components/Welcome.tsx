// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowRight, Check, MapPin, Sparkles, User, Users } from "lucide-react";
import type { PerspectiveOutput, Place } from "../types";
import { callTool, sendMessage } from "../bridge";
import { formatDate } from "../astro";
import { countryDe, shortPlace } from "./Sections";

const placeLabel = (p: Place) => [p.name, p.region && p.region !== p.name ? p.region : null, countryDe(p.country_code, p.country_name)].filter(Boolean).join(", ");
const population = (n: number) => n >= 1000 ? `${Math.round(n / 1000).toLocaleString("de-DE")} Tsd. Einwohner` : `${n} Einwohner`;

export function Welcome() {
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [approx, setApprox] = useState(false);
  const [query, setQuery] = useState("");
  const [place, setPlace] = useState<Place | null>(null);
  const [options, setOptions] = useState<Place[]>([]);
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ids = { list: useId(), name: useId(), date: useId(), time: useId(), place: useId() };
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    window.clearTimeout(timer.current);
    if (place || query.trim().length < 2) { setOptions([]); return; }
    timer.current = window.setTimeout(async () => {
      try {
        const result = await callTool<{ candidates: Place[] }>("search_places", { query: query.trim(), limit: 6 });
        setOptions(result?.candidates ?? []);
        setOpen(true);
        setActive(-1);
      } catch { setOptions([]); }
    }, 300);
    return () => window.clearTimeout(timer.current);
  }, [query, place]);

  const choose = (p: Place) => { setPlace(p); setQuery(placeLabel(p)); setOpen(false); };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!date || !time || !query.trim()) { setError("Bitte Datum, Uhrzeit und Geburtsort angeben."); return; }
    setError(null);
    const where = place ? `${placeLabel(place)} (place_id ${place.place_id})` : query.trim();
    const named = name.trim() ? ` Name: ${name.trim()}.` : "";
    await sendMessage(`Bereite bitte ein Geburtshoroskop für diese Daten vor: geboren am ${formatDate(date)} um ${time} Uhr (${approx ? "ungefähre" : "exakte"} Uhrzeit) in ${where}.${named} Die Perspektive ist nicht angegeben; rufe calculate_chart mit perspective=unknown auf.`);
    setSent(true);
  };

  const onKey = (e: KeyboardEvent) => {
    if (!open || !options.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive(a => (a + 1) % options.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive(a => (a - 1 + options.length) % options.length); }
    else if (e.key === "Enter" && active >= 0) { e.preventDefault(); choose(options[active]); }
    else if (e.key === "Escape") setOpen(false);
  };

  if (sent) {
    return (
      <section className="card rise" aria-live="polite">
        <h2><Check size={20} aria-hidden="true" /> Angekommen</h2>
        <p className="muted" style={{ marginTop: 8 }}>Enki prüft jetzt die Angaben. Falls die Perspektive noch offen ist, erscheint gleich die passende Auswahl.</p>
      </section>
    );
  }

  return (
    <section className="card rise" aria-labelledby="welcome-h">
      <div className="section-head">
        <h2 id="welcome-h">Erzähl Enki von deiner Geburt</h2>
        <span className="note">Enki rechnet sofort</span>
      </div>
      <form className="form" onSubmit={e => void submit(e)} noValidate>
        <div className="form-grid">
          <div className="field">
            <label htmlFor={ids.name}>Name <span className="muted">(optional)</span></label>
            <input id={ids.name} type="text" autoComplete="given-name" value={name} onChange={e => setName(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor={ids.date}>Geburtsdatum</label>
            <input id={ids.date} type="date" min="1800-01-01" max="2399-12-31" required value={date} onChange={e => setDate(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor={ids.time}>Uhrzeit</label>
            <input id={ids.time} type="time" required value={time} onChange={e => setTime(e.target.value)} />
            <label className="check"><input type="checkbox" checked={approx} onChange={e => setApprox(e.target.checked)} />Uhrzeit ist nur ungefähr</label>
          </div>
          <div className="field">
            <label htmlFor={ids.place}>Geburtsort</label>
            <input id={ids.place} type="text" role="combobox" aria-autocomplete="list" aria-expanded={open && options.length > 0} aria-controls={ids.list}
              aria-activedescendant={active >= 0 ? `${ids.list}-${active}` : undefined} autoComplete="off" required value={query}
              onChange={e => { setQuery(e.target.value); setPlace(null); }} onKeyDown={onKey} onBlur={() => window.setTimeout(() => setOpen(false), 150)} />
            {open && options.length > 0 && (
              <ul className="suggestions" id={ids.list} role="listbox">
                {options.map((p, i) => (
                  <li key={p.place_id} id={`${ids.list}-${i}`} role="option" aria-selected={i === active} onMouseDown={e => { e.preventDefault(); choose(p); }}>
                    <strong>{p.name}</strong> <span className="muted small">{placeLabel(p).slice(p.name.length + 2)}</span>
                  </li>
                ))}
              </ul>
            )}
            <span className="hint">{place ? <><MapPin size={12} aria-hidden="true" /> Stadtzentrum als Näherung</> : "Tippe und wähle einen Vorschlag."}</span>
          </div>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div><button className="primary" type="submit"><Sparkles aria-hidden="true" />Horoskop berechnen<ArrowRight aria-hidden="true" /></button></div>
      </form>
    </section>
  );
}

export function PlaceChoice({ candidates }: { candidates: Place[] }) {
  const [pending, setPending] = useState<number | null>(null);
  const [confirmed, setConfirmed] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const similar = candidates.some(c => c.match === "similar");
  const pick = async (p: Place) => {
    setPending(p.place_id);
    setError(null);
    try {
      await sendMessage(`Gemeint ist ${placeLabel(p)} – bitte mit place_id ${p.place_id} rechnen.`);
      setConfirmed(p.place_id);
    } catch {
      setError("Die Auswahl konnte nicht gesendet werden. Bitte versuche es noch einmal.");
    } finally {
      setPending(null);
    }
  };
  return (
    <section className="card rise" aria-labelledby="choice-h" aria-busy={pending !== null}>
      <div className="section-head">
        <h2 id="choice-h">Welcher Ort ist gemeint?</h2>
        {similar && <span className="note">Nur ähnliche Treffer</span>}
      </div>
      <div className="choices">
        {candidates.map(p => (
          <button key={p.place_id} type="button" className="choice" disabled={pending !== null || confirmed !== null} onClick={() => void pick(p)} aria-pressed={confirmed === p.place_id}>
            <span><strong>{p.name}</strong><span className="muted small">{placeLabel(p).slice(p.name.length + 2)} · {population(p.population)}</span></span>
            {confirmed === p.place_id ? <Check aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
          </button>
        ))}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <p className="sr-only" aria-live="polite">{confirmed !== null ? "Ortsauswahl erfolgreich gesendet." : ""}</p>
    </section>
  );
}

export function PerspectiveChoice({ output }: { output: PerspectiveOutput }) {
  const [pending, setPending] = useState<"self" | "other" | null>(null);
  const [confirmed, setConfirmed] = useState<"self" | "other" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { input } = output;
  const pick = async (perspective: "self" | "other") => {
    setPending(perspective);
    setError(null);
    try {
      // Bewusst ohne place_id: Der Server nennt im Modelltext bereits lat, lon und timezone,
      // und ChartInput erlaubt genau eine Ortsangabe – beides zusammen wäre ein Fehler.
      await sendMessage(`Ich wähle ${perspective === "self" ? "„Für mich“" : "„Über diese Person“"}. Rufe calculate_chart jetzt erneut mit perspective=${perspective} auf. Übernimm alle Rechenargumente aus dem Modelltext der unmittelbar vorherigen Tool-Antwort sowie Name, Datum, Uhrzeit und time_quality aus ihrem strukturierten Ergebnis unverändert; füge keine weitere Ortsangabe hinzu. Stelle keine weitere Perspektivfrage.`);
      setConfirmed(perspective);
    } catch {
      setError("Die Auswahl konnte nicht gesendet werden. Bitte versuche es noch einmal.");
    } finally {
      setPending(null);
    }
  };
  return (
    <section className="card rise" aria-labelledby="perspective-h" aria-busy={pending !== null}>
      <div className="understood">
        <span className="kicker">Das habe ich verstanden</span>
        <p><strong>{input.name ?? "Name nicht angegeben"}</strong> · {formatDate(input.date)} · {input.time_quality === "approximate" ? "ca. " : ""}{input.time.slice(0, 5)} Uhr · {shortPlace(input.place)}</p>
      </div>
      <div className="section-head perspective-question">
        <h2 id="perspective-h">Für wen ist dieses Horoskop?</h2>
        <span className="note">Eine kurze Auswahl</span>
      </div>
      <div className="choices">
        <button type="button" className="choice" disabled={pending !== null || confirmed !== null} onClick={() => void pick("self")} aria-pressed={confirmed === "self"}>
          <span><strong>Für mich</strong><span className="muted small">Enki spricht dich mit du an</span></span>
          {confirmed === "self" ? <Check aria-hidden="true" /> : <User aria-hidden="true" />}
        </button>
        <button type="button" className="choice" disabled={pending !== null || confirmed !== null} onClick={() => void pick("other")} aria-pressed={confirmed === "other"}>
          <span><strong>Über diese Person</strong><span className="muted small">Enki schreibt über sie, für dich</span></span>
          {confirmed === "other" ? <Check aria-hidden="true" /> : <Users aria-hidden="true" />}
        </button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <p className="sr-only" aria-live="polite">{confirmed ? "Auswahl erfolgreich gesendet. Enki berechnet jetzt das Horoskop." : ""}</p>
    </section>
  );
}
