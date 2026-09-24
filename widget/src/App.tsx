// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useMemo, useState } from "react";
import type { ChartOutput } from "./types";
import { connect, type HostSnapshot } from "./bridge";
import { wheelData } from "./astro";
import { Wheel, WheelLegend } from "./components/Wheel";
import { Balance, BigThree, Chapters, DataTable, Descendant, Footer, Hero, Person, WheelActions } from "./components/Sections";
import { PerspectiveChoice, PlaceChoice, Welcome } from "./components/Welcome";

const prefersDark = () => window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? true;

export function App() {
  const [host, setHost] = useState<HostSnapshot>({ output: null, full: null, theme: null, error: false });
  useEffect(() => connect(setHost), []);

  const theme = host.theme ?? (prefersDark() ? "dark" : "light");
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  const output = host.output;
  if (host.error) {
    return (
      <main className="enki">
        <Hero />
        <section className="card" role="status"><h2>Das hat nicht geklappt</h2><p className="muted" style={{ marginTop: 8 }}>Die Berechnung konnte nicht abgeschlossen werden. Den Hinweis findest du im Chat.</p></section>
        <Footer />
      </main>
    );
  }
  if (output?.status === "chapter_menu") {
    return (
      <main className="enki">
        <section className="card rise">
          <Chapters perspective={output.perspective} name={output.name} written={output.written} />
        </section>
      </main>
    );
  }
  if (output?.status === "needs_place_choice") {
    return <main className="enki"><Hero /><PlaceChoice candidates={output.candidates} /><Footer /></main>;
  }
  if (output?.status === "needs_perspective") {
    // Ohne Banner: Die Zwischenfrage soll allein stehen, der Banner gehört zur fertigen Analyse.
    return <main className="enki"><PerspectiveChoice output={output} /><Footer /></main>;
  }
  if (output?.status === "calculated") return <ChartView chart={output} host={host} />;
  return <main className="enki"><Hero /><Welcome /><Footer /></main>;
}

function ChartView({ chart, host }: { chart: ChartOutput; host: HostSnapshot }) {
  const data = useMemo(() => wheelData(chart, host.full), [chart, host.full]);
  const label = useMemo(() => {
    const ac = chart.axes.AC, mc = chart.axes.MC;
    const planets = Object.entries(chart.planets).slice(0, 10).map(([n, p]) => `${n} ${p.sign} ${p.display}, Haus ${p.house}${p.retrograde ? ", rückläufig" : ""}`);
    return `Aszendent ${ac.sign} ${ac.display}, MC ${mc.sign} ${mc.display}. ${planets.join("; ")}. Tabelle mit allen Werten unter „Alle Positionen“.`;
  }, [chart]);

  return (
    <main className="enki">
      <Hero />
      <Person chart={chart} />
      <BigThree chart={chart} />
      <Descendant chart={chart} />
      <section className="card rise" aria-labelledby="wheel-h" style={{ animationDelay: "160ms" }}>
        <div className="section-head">
          <h2 id="wheel-h">{chart.perspective === "self" ? "Dein Horoskop-Rad" : "Horoskop-Rad"}</h2>
          <WheelActions />
        </div>
        <div className="wheel-wrap">
          <Wheel data={data} aspects={host.full?.aspects ?? chart.aspects} label={label} />
          <WheelLegend />
        </div>
        <p className="small muted" style={{ marginTop: 16, textAlign: "center" }}>
          Aszendent links, Deszendent rechts, MC oben · Häuser nach Placidus · Linien zeigen die Aspekte der Planeten.
        </p>
      </section>
      <Balance chart={chart} />
      <DataTable chart={chart} />
      <section className="card rise" style={{ animationDelay: "240ms" }}>
        <Chapters perspective={chart.perspective} name={chart.input.name} />
      </section>
      <Footer chart={chart} />
    </main>
  );
}
