import assert from "node:assert/strict";
import test from "node:test";

import { construireCalendrierSemaine } from "../lib/calendrier-semaine.ts";

test("construit les sept jours du lundi au dimanche", () => {
  const jours = construireCalendrierSemaine("2026-11-30", []);

  assert.deepEqual(jours.map((jour) => jour.date), [
    "2026-11-30",
    "2026-12-01",
    "2026-12-02",
    "2026-12-03",
    "2026-12-04",
    "2026-12-05",
    "2026-12-06",
  ]);
  assert.ok(jours.every((jour) => jour.quarts.length === 0));
});

test("range les quarts sous le bon jour et par heure de début", () => {
  const jours = construireCalendrierSemaine("2026-11-30", [
    { id: "hors-semaine", date: "2026-12-07", debut: "08:00" },
    { id: "mercredi-midi", date: "2026-12-02", debut: "13:00" },
    { id: "lundi", date: "2026-11-30", debut: "09:00" },
    { id: "mercredi-matin", date: "2026-12-02", debut: "08:30" },
  ]);

  assert.deepEqual(jours[0].quarts.map((quart) => quart.id), ["lundi"]);
  assert.deepEqual(jours[2].quarts.map((quart) => quart.id), ["mercredi-matin", "mercredi-midi"]);
  assert.equal(jours.flatMap((jour) => jour.quarts).some((quart) => quart.id === "hors-semaine"), false);
});
