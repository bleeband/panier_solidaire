import { lireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Prisma } from "../../../generated/prisma/client";
import { heureMontreal } from "@/lib/heure-montreal";

export async function PATCH(request: Request) {
  const role = await lireRole();
  if (!role) return Response.json({ erreur: "Connexion requise." }, { status: 401 });
  if (role !== "secretaire") return Response.json({ erreur: "Accès refusé." }, { status: 403 });

  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return Response.json({ erreur: "Données invalides." }, { status: 400 });
  }

  const data = await request.json().catch(() => null);
  const id = data?.id;
  const presence = data?.presence;
  const anciennePresence = data?.anciennePresence;
  const valide = (valeur: unknown) => valeur === null || typeof valeur === "boolean";

  if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ||
      !valide(presence) || !valide(anciennePresence)) {
    return Response.json({ erreur: "Présence invalide." }, { status: 400 });
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const inscription = await tx.inscription.findUnique({
        where: { id },
        include: { quart: true },
      });
      if (!inscription || inscription.presence !== anciennePresence) {
        return Response.json({ erreur: "L'inscription a changé. Actualise l'horaire." }, { status: 409 });
      }

      const fin = inscription.quart.date.toISOString().slice(0, 10) + "T" +
        inscription.quart.heure_fin.toISOString().slice(11, 16);
      if (presence !== null && fin > heureMontreal()) {
        return Response.json({ erreur: "Le quart doit être terminé avant de confirmer une présence." }, { status: 400 });
      }
      await tx.inscription.update({ where: { id }, data: { presence } });
      return Response.json({ presence });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2034", "P2025"].includes(error.code)) {
      return Response.json({ erreur: "L'inscription a changé. Actualise l'horaire." }, { status: 409 });
    }
    console.error("Erreur enregistrement présence :", error);
    return Response.json({ erreur: "Impossible d'enregistrer la présence." }, { status: 500 });
  }
}
