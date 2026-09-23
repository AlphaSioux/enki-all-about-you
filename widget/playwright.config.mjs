// SPDX-License-Identifier: AGPL-3.0-or-later
import { defineConfig } from "playwright/test";

export default defineConfig({
  testDir: "./e2e", timeout: 30_000, outputDir: "test-results/sky",
  use: { baseURL: "http://127.0.0.1:4173", colorScheme: "dark", reducedMotion: "no-preference" },
  webServer: { command: "python -m http.server 4173 --directory dist", url: "http://127.0.0.1:4173/sky-preview.html", reuseExistingServer: true },
});
