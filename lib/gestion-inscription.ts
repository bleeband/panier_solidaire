import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function creerJetonGestion() {
  const jeton = randomBytes(32).toString("base64url");
  return { jeton, hash: hacherJetonGestion(jeton) };
}

export function hacherJetonGestion(jeton: string) {
  return createHash("sha256").update(jeton, "utf8").digest("hex");
}

export function lireJetonGestion(request: Request) {
  const autorisation = request.headers.get("authorization");
  const correspondance = autorisation?.match(/^Bearer ([A-Za-z0-9_-]{43})$/);
  return correspondance?.[1] ?? null;
}

export function jetonValide(jeton: string, hashAttendu: string | null) {
  if (!hashAttendu) return false;
  const obtenu = Buffer.from(hacherJetonGestion(jeton), "hex");
  const attendu = Buffer.from(hashAttendu, "hex");
  return obtenu.length === attendu.length && timingSafeEqual(obtenu, attendu);
}
