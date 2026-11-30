import { Suspense } from "react";
import { redirect } from "next/navigation";
import { lireRole } from "@/lib/auth";
import Rapport from "./rapport";
import { heureMontreal } from "@/lib/heure-montreal";

async function RapportsProteges() {
  const role = await lireRole();
  if (!role) redirect("/connexion");
  if (role !== "direction") redirect("/coordination");

  const maintenant = heureMontreal();
  const annee = Number(maintenant.slice(0, 4));
  const trimestre = Math.ceil(Number(maintenant.slice(5, 7)) / 3);
  return <Rapport annee={annee} trimestreInitial={trimestre} />;
}

export default function RapportsPage() {
  return (
    <Suspense fallback={<p>Chargement...</p>}>
      <RapportsProteges />
    </Suspense>
  );
}
