import assert from "node:assert/strict";
import test from "node:test";

import { debutJourMontreal, quartPasse } from "../lib/heure-montreal.ts";

test("exclut les dates antérieures mais accepte aujourd'hui et demain", () => {
  const maintenant = new Date("2026-11-30T16:00:00Z");
  assert.equal(quartPasse(new Date("2026-11-29"), maintenant), true);
  assert.equal(quartPasse(new Date("2026-11-30"), maintenant), false);
  assert.equal(quartPasse(new Date("2026-12-01"), maintenant), false);
});

test("change de jour à minuit à Montréal et non à minuit UTC", () => {
  assert.equal(debutJourMontreal(new Date("2026-12-01T04:59:59Z")).toISOString(), "2026-11-30T00:00:00.000Z");
  assert.equal(debutJourMontreal(new Date("2026-12-01T05:00:00Z")).toISOString(), "2026-12-01T00:00:00.000Z");
  assert.equal(debutJourMontreal(new Date("2026-07-01T03:59:59Z")).toISOString(), "2026-06-30T00:00:00.000Z");
  assert.equal(debutJourMontreal(new Date("2026-07-01T04:00:00Z")).toISOString(), "2026-07-01T00:00:00.000Z");
});
