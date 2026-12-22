// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useState } from "react";
import { connect, type HostSnapshot } from "./bridge";
import { Chapters, Footer, Hero } from "./components/Sections";
import { ChartScreen } from "./components/ChartViews";
import { PerspectiveChoice, PlaceChoice, Welcome } from "./components/Welcome";

const prefersDark = () => window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? true;

export function App() {
  const [host, setHost] = useState<HostSnapshot>({ output: null, full: null, theme: null, mode: null, error: false });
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
  if (output?.status === "calculated") return <ChartScreen chart={output} full={host.full} mode={host.mode} />;
  return <main className="enki"><Hero /><Welcome /><Footer /></main>;
}
