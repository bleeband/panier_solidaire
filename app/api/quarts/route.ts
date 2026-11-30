import { prisma } from "@/lib/prisma";
import { debutJourMontreal } from "@/lib/heure-montreal";
import { connection } from "next/server";

export async function GET() {
  await connection();

  try {
    const quarts = await prisma.quart.findMany({
      where: { date: { gte: debutJourMontreal() } },
      orderBy: {
        date: "asc",
      },
      include: {
        _count: {
          select: { inscriptions: true },
        },
      },
    });

    const resultat = quarts.map((quart) => ({
      id: quart.id,
      date: quart.date.toISOString().slice(0, 10),
      heureDebut: quart.heure_debut.toISOString().slice(11, 16),
      heureFin: quart.heure_fin.toISOString().slice(11, 16),
      tache: quart.tache,
      capacite: quart.nombre_benevoles_requis,
      placesRestantes: Math.max(
        0,
        quart.nombre_benevoles_requis - quart._count.inscriptions,
      ),
    }));

    return Response.json(resultat, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Erreur API quarts :", error);

    return Response.json(
      { erreur: "Impossible de récupérer les quarts." },
      { status: 500 },
    );
  }
}
