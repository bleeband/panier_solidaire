import { Suspense } from "react";
import { redirect } from "next/navigation";
import { lireRole } from "@/lib/auth";
import Horaire from "./horaire";

async function CoordinationProtegee() {
  if (await lireRole() !== "secretaire") redirect("/connexion");

  return <Horaire />;
}

export default function CoordinationPage() {
  return (
    <Suspense fallback={<p>Chargement...</p>}>
      <CoordinationProtegee />
    </Suspense>
  );
}
