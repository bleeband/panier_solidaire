import assert from "node:assert/strict";
import test from "node:test";

import { creerCalendrierQuart } from "../lib/calendrier.ts";

test("génère un événement calendrier compatible avec le fuseau de Montréal", () => {
  const calendrier = creerCalendrierQuart({
    id: "123e4567-e89b-12d3-a456-426614174000",
    date: "2026-12-03",
    heureDebut: "09:00",
    heureFin: "12:30",
    tache: "Préparation, paniers; équipe A",
  }, new Date("2026-12-02T15:00:00Z"));

  assert.match(calendrier, /BEGIN:VCALENDAR\r\n/);
  assert.match(calendrier, /DTSTAMP:20261202T150000Z/);
  assert.match(calendrier, /DTSTART;TZID=America\/Toronto:20261203T090000/);
  assert.match(calendrier, /DTEND;TZID=America\/Toronto:20261203T123000/);
  assert.match(calendrier, /SUMMARY:Panier solidaire - Préparation\\, paniers\\; équipe A/);
  assert.match(calendrier, /STATUS:CONFIRMED/);
  assert.ok(calendrier.endsWith("END:VCALENDAR\r\n"));
});
