"use server";

import { redirect } from "next/navigation";
import { creerSession, supprimerSession, verifierIdentifiants } from "@/lib/auth";

export async function connecter(formulaire: FormData) {
  const identifiant = String(formulaire.get("identifiant") ?? "").trim();
  const motDePasse = String(formulaire.get("motDePasse") ?? "");

  const role = verifierIdentifiants(identifiant, motDePasse);
  if (!role) {
    redirect("/connexion?erreur=1");
  }

  await creerSession(role);
  redirect(role === "direction" ? "/rapports" : "/coordination");
}

export async function deconnecter() {
  await supprimerSession();
  redirect("/connexion");
}
