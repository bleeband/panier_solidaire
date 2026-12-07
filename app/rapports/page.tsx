import { Suspense } from "react";
import { redirect } from "next/navigation";
import { lireRole } from "@/lib/auth";
import Rapport from "./rapport";

async function RapportsProteges() {
  const role = await lireRole();
  if (!role) redirect("/connexion");
  if (role !== "direction") redirect("/coordination");

  return <Rapport />;
}

export default function RapportsPage() {
  return (
    <Suspense fallback={<p>Chargement...</p>}>
      <RapportsProteges />
    </Suspense>
  );
}
