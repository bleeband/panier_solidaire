import assert from "node:assert/strict";
import test from "node:test";

import { creerJetonGestion, hacherJetonGestion, jetonValide } from "../lib/gestion-inscription.ts";

test("génère des jetons opaques distincts de 256 bits", () => {
  const premier = creerJetonGestion();
  const second = creerJetonGestion();

  assert.match(premier.jeton, /^[A-Za-z0-9_-]{43}$/);
  assert.match(premier.hash, /^[0-9a-f]{64}$/);
  assert.notEqual(premier.jeton, second.jeton);
  assert.notEqual(premier.hash, second.hash);
  assert.equal(premier.hash, hacherJetonGestion(premier.jeton));
});

test("refuse un jeton absent, invalide ou lié à une autre inscription", () => {
  const premiereInscription = creerJetonGestion();
  const autreInscription = creerJetonGestion();

  assert.equal(jetonValide(premiereInscription.jeton, premiereInscription.hash), true);
  assert.equal(jetonValide(autreInscription.jeton, premiereInscription.hash), false);
  assert.equal(jetonValide(premiereInscription.jeton, null), false);
});
