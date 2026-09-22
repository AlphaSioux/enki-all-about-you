// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useMemo, useState, type ReactElement } from "react";
import type { ChartOutput, Direction } from "./types";
import { connect, loadWidgetState, saveWidgetState, type HostSnapshot } from "./bridge";
import { SIGNS, signIndex, wheelData } from "./astro";
import { Wheel, WheelLegend } from "./components/Wheel";
import { BigThree, Chapters, DataTable, DraftSwitch, Elements, Footer, Hero, Person, WheelActions } from "./components/Sections";
import { PlaceChoice, Welcome } from "./components/Welcome";

const DIRECTIONS: Direction[] = ["kosmos", "tagebuch", "abzu"];
const prefersDark = () => window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? true;

export function App({ initialDirection }: { initialDirection?: Direction }) {
  const [host, setHost] = useState<HostSnapshot>({ output: null, full: null, theme: null, error: false });
  const [direction, setDirection] = useState<Direction>(() => {
    const saved = loadWidgetState<Direction>("direction");
    return initialDirection ?? (saved && DIRECTIONS.includes(saved) ? saved : "kosmos");
  });
  useEffect(() => connect(setHost), []);

  const theme = host.theme ?? (prefersDark() ? "dark" : "light");
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.direction = direction;
    root.style.colorScheme = theme;
  }, [theme, direction]);

  const choose = (d: Direction) => { setDirection(d); saveWidgetState("direction", d); };
  const switcher = <DraftSwitch value={direction} onChange={choose} />;
  const output = host.output;

  if (host.error) {
    return (
      <main className="enki">
        <Hero />
        <section className="card" role="status"><h2>Das hat nicht geklappt</h2><p className="muted" style={{ marginTop: 8 }}>Die Berechnung konnte nicht abgeschlossen werden. Den Hinweis findest du im Chat.</p></section>
        <Footer>{switcher}</Footer>
      </main>
    );
  }
  if (output?.status === "needs_place_choice") {
    return <main className="enki"><Hero /><PlaceChoice candidates={output.candidates} /><Footer>{switcher}</Footer></main>;
  }
  if (output?.status === "calculated") return <ChartView chart={output} host={host} switcher={switcher} />;
  return <main className="enki"><Hero full /><Welcome /><Footer>{switcher}</Footer></main>;
}

function ChartView({ chart, host, switcher }: { chart: ChartOutput; host: HostSnapshot; switcher: ReactElement }) {
  const data = useMemo(() => wheelData(chart, host.full), [chart, host.full]);
  const label = useMemo(() => {
    const ac = chart.axes.AC, mc = chart.axes.MC;
    const planets = Object.entries(chart.planets).slice(0, 10).map(([n, p]) => `${n} ${p.sign} ${p.display}, Haus ${p.house}${p.retrograde ? ", rückläufig" : ""}`);
    return `Aszendent ${ac.sign} ${ac.display}, MC ${mc.sign} ${mc.display}. ${planets.join("; ")}. Tabelle mit allen Werten unter „Alle Positionen“.`;
  }, [chart]);
  const acSign = SIGNS[signIndex(chart.axes.AC.sign)];

  return (
    <main className="enki">
      <Hero />
      <Person chart={chart} />
      <BigThree chart={chart} />
      <section className="card rise" aria-labelledby="wheel-h" style={{ animationDelay: "160ms" }}>
        <div className="section-head">
          <h2 id="wheel-h">{chart.perspective === "self" ? "Dein Horoskop-Rad" : "Horoskop-Rad"}</h2>
          <WheelActions />
        </div>
        <div className="chart-grid">
          <div className="wheel-wrap">
            <Wheel data={data} aspects={host.full?.aspects ?? chart.aspects} label={label} />
            <WheelLegend />
          </div>
          <Elements chart={chart} />
        </div>
        <p className="small muted" style={{ marginTop: 16 }}>Aszendent {acSign} links · Häuser nach Placidus · Linien zeigen die engsten Aspekte.</p>
      </section>
      <section className="card rise" style={{ animationDelay: "220ms" }}>
        <Chapters perspective={chart.perspective} name={chart.input.name} />
      </section>
      <DataTable chart={chart} />
      <Footer chart={chart}>{switcher}</Footer>
    </main>
  );
}
