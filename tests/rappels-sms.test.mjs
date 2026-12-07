import assert from "node:assert/strict";
import test from "node:test";

import {
  creerMessageRappel,
  creerMessageConfirmation,
  dateDemainMontreal,
  normaliserTelephoneE164,
} from "../lib/rappels-sms.ts";

test("normalise les numéros canadiens et accepte le format E.164", () => {
  assert.equal(normaliserTelephoneE164("514 555-0123"), "+15145550123");
  assert.equal(normaliserTelephoneE164("1 (514) 555-0123"), "+15145550123");
  assert.equal(normaliserTelephoneE164("+33 6 12 34 56 78"), "+33612345678");
  assert.equal(normaliserTelephoneE164("555"), null);
});

test("produit une confirmation SMS courte avec un lien calendrier", () => {
  const url = "https://paniersolidaire.vercel.app/c/123e4567-e89b-12d3-a456-426614174000";
  const message = creerMessageConfirmation(url);

  assert.match(message, /Calendrier:/);
  assert.match(message, /STOP/);
  assert.match(message, new RegExp(url));
  assert.ok(message.length <= 160);
});

test("calcule le lendemain selon la date civile de Montréal", () => {
  assert.equal(dateDemainMontreal(new Date("2026-03-08T04:30:00Z")), "2026-03-08");
  assert.equal(dateDemainMontreal(new Date("2026-12-31T18:00:00Z")), "2027-01-01");
});

test("produit un rappel court avec la procédure de désabonnement", () => {
  const message = creerMessageRappel({
    date: "2026-12-03",
    heureDebut: "09:00",
    heureFin: "12:00",
    tache: "Préparation des paniers",
  });

  assert.match(message, /2026-12-03/);
  assert.match(message, /09:00-12:00/);
  assert.match(message, /STOP/);
  assert.ok(message.length <= 160);
});
