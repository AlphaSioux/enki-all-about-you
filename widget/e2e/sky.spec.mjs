// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from "playwright/test";

async function ready(page, url) {
  await page.goto(url); await page.waitForFunction(() => Boolean(window.__enkiSky)); await page.waitForTimeout(2800);
}

test("Nacht am Schreibtisch", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await ready(page, "/sky-preview.html?scene=night");
  await expect(page.locator("canvas")).toHaveScreenshot("nacht-desktop.png", { animations: "disabled" });
});
test("Tagesübergang", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 }); await page.goto("/sky-preview.html"); await page.waitForFunction(() => Boolean(window.__enkiSky)); await page.waitForTimeout(900);
  await page.screenshot({ path: "test-results/sky/tagesuebergang.png", animations: "disabled" });
});
test("Telefon 375 Pixel", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 }); await ready(page, "/sky-preview.html?scene=night");
  await page.screenshot({ path: "test-results/sky/telefon-375.png", animations: "disabled" });
});
for (const body of ["Saturn", "Mond"]) test(`Nahaufnahme ${body}`, async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await ready(page, "/sky-preview.html?scene=night");
  await page.evaluate(name => window.__enkiSky.focus(name), body); await page.waitForTimeout(900);
  await page.screenshot({ path: `test-results/sky/${body.toLowerCase()}-nah.png`, animations: "disabled" });
});
