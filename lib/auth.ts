import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { connection } from "next/server";

type Role = "secretaire" | "direction";

const NOM_COOKIE = "panier_session";
const DUREE_SESSION = 8 * 60 * 60;

function egal(a: string, b: string) {
  return timingSafeEqual(
    createHash("sha256").update(a).digest(),
    createHash("sha256").update(b).digest(),
  );
}

export function verifierIdentifiants(identifiant: string, motDePasse: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    console.warn("SESSION_SECRET absent ou trop court.");
    return null;
  }

  const comptes = [
    { role: "secretaire" as const, identifiant: process.env.SECRETAIRE_IDENTIFIANT, motDePasse: process.env.SECRETAIRE_MOT_DE_PASSE },
    { role: "direction" as const, identifiant: process.env.DIRECTION_IDENTIFIANT, motDePasse: process.env.DIRECTION_MOT_DE_PASSE },
  ];

  const correspondances = comptes.filter((compte) =>
    compte.identifiant && compte.motDePasse &&
    egal(identifiant, compte.identifiant) && egal(motDePasse, compte.motDePasse),
  );
  return correspondances.length === 1 ? correspondances[0].role : null;
}

function signer(valeur: string, secret: string) {
  return createHmac("sha256", secret).update(valeur).digest("base64url");
}

export async function creerSession(role: Role) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("Session non configurée.");

  const expiration = Math.floor(Date.now() / 1000) + DUREE_SESSION;
  const valeur = `${role}.${expiration}`;

  (await cookies()).set(NOM_COOKIE, `${valeur}.${signer(valeur, secret)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DUREE_SESSION,
  });
}

export async function lireRole(): Promise<Role | null> {
  await connection();
  const secret = process.env.SESSION_SECRET;
  const session = (await cookies()).get(NOM_COOKIE)?.value;
  if (!secret || secret.length < 32 || !session) return null;

  const parties = session.split(".");
  if (parties.length !== 3) return null;

  const [role, expiration, signature] = parties;
  if (role !== "secretaire" && role !== "direction") return null;
  if (!/^\d+$/.test(expiration) || Number(expiration) <= Math.floor(Date.now() / 1000)) return null;
  if (!egal(signature, signer(`${role}.${expiration}`, secret))) return null;

  return role;
}

export async function supprimerSession() {
  (await cookies()).delete(NOM_COOKIE);
}
