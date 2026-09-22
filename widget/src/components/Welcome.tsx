// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowRight, Check, MapPin, Sparkles } from "lucide-react";
import type { Place } from "../types";
import { callTool, sendMessage } from "../bridge";
import { formatDate } from "../astro";
import { countryDe } from "./Sections";

const placeLabel = (p: Place) => [p.name, p.region && p.region !== p.name ? p.region : null, countryDe(p.country_code, p.country_name)].filter(Boolean).join(", ");
const population = (n: number) => n >= 1000 ? `${Math.round(n / 1000).toLocaleString("de-DE")} Tsd. Einwohner` : `${n} Einwohner`;

export function Welcome() {
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [approx, setApprox] = useState(false);
  const [whose, setWhose] = useState<"self" | "other">("self");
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
    const who = whose === "self" ? "mein Geburtshoroskop" : `das Geburtshoroskop von ${name.trim() || "einer anderen Person"}`;
    const wish = whose === "self" ? "Das ist mein eigenes Horoskop." : `Ich möchte ${name.trim() || "diese Person"} besser verstehen.`;
    const where = place ? `${placeLabel(place)} (place_id ${place.place_id})` : query.trim();
    const named = whose === "self" && name.trim() ? ` Mein Name: ${name.trim()}.` : "";
    await sendMessage(`Berechne bitte ${who}: geboren am ${formatDate(date)} um ${time} Uhr (${approx ? "ungefähre" : "exakte"} Uhrzeit) in ${where}. ${wish}${named}`);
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
        <p className="muted" style={{ marginTop: 8 }}>Enki berechnet das Horoskop jetzt im Chat und beginnt dann mit der Analyse.</p>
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
        <fieldset>
          <legend className="sr-only">Wessen Horoskop?</legend>
          <div className="segmented" role="radiogroup" aria-label="Wessen Horoskop?">
            <label><input type="radio" name="whose" checked={whose === "self"} onChange={() => setWhose("self")} />Mein Horoskop</label>
            <label><input type="radio" name="whose" checked={whose === "other"} onChange={() => setWhose("other")} />Andere Person</label>
          </div>
        </fieldset>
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
  const [chosen, setChosen] = useState<number | null>(null);
  const similar = candidates.some(c => c.match === "similar");
  const pick = async (p: Place) => {
    setChosen(p.place_id);
    await sendMessage(`Gemeint ist ${placeLabel(p)} – bitte mit place_id ${p.place_id} rechnen.`);
  };
  return (
    <section className="card rise" aria-labelledby="choice-h">
      <div className="section-head">
        <h2 id="choice-h">Welcher Ort ist gemeint?</h2>
        {similar && <span className="note">Nur ähnliche Treffer</span>}
      </div>
      <div className="choices">
        {candidates.map(p => (
          <button key={p.place_id} type="button" className="choice" disabled={chosen !== null} onClick={() => void pick(p)} aria-pressed={chosen === p.place_id}>
            <span><strong>{p.name}</strong><span className="muted small">{placeLabel(p).slice(p.name.length + 2)} · {population(p.population)}</span></span>
            {chosen === p.place_id ? <Check aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
          </button>
        ))}
      </div>
    </section>
  );
}
