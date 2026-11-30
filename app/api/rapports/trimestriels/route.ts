import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { lireRole } from "@/lib/auth";

type TotalTrimestriel = {
  numero: 1 | 2 | 3 | 4;
  totalMinutes: number;
  presencesConfirmees: number;
};

const reponseSansCache = (corps: unknown, statut = 200) =>
  NextResponse.json(corps, {
    status: statut,
    headers: { "Cache-Control": "no-store" },
  });

export async function GET(request: Request) {
  const role = await lireRole();
  if (!role) return reponseSansCache({ erreur: "Connexion requise." }, 401);
  if (role !== "direction") return reponseSansCache({ erreur: "Accès refusé." }, 403);

  const valeurAnnee = new URL(request.url).searchParams.get("annee");
  const annee = Number(valeurAnnee);

  if (!Number.isInteger(annee) || annee < 2000 || annee > 2100) {
    return reponseSansCache({ erreur: "L’année demandée est invalide." }, 400);
  }

  const debut = new Date(Date.UTC(annee, 0, 1));
  const fin = new Date(Date.UTC(annee + 1, 0, 1));

  try {
    const inscriptions = await prisma.inscription.findMany({
      where: {
        presence: true,
        quart: {
          date: {
            gte: debut,
            lt: fin,
          },
        },
      },
      select: {
        quart: {
          select: {
            date: true,
            heure_debut: true,
            heure_fin: true,
          },
        },
      },
    });

    const trimestres: TotalTrimestriel[] = [1, 2, 3, 4].map((numero) => ({
      numero: numero as TotalTrimestriel["numero"],
      totalMinutes: 0,
      presencesConfirmees: 0,
    }));

    for (const inscription of inscriptions) {
      const { date, heure_debut: heureDebut, heure_fin: heureFin } = inscription.quart;
      const trimestre = trimestres[Math.floor(date.getUTCMonth() / 3)];
      const debutMinutes = heureDebut.getUTCHours() * 60 + heureDebut.getUTCMinutes();
      const finMinutes = heureFin.getUTCHours() * 60 + heureFin.getUTCMinutes();
      const duree = finMinutes - debutMinutes;

      if (duree > 0) {
        trimestre.totalMinutes += duree;
        trimestre.presencesConfirmees += 1;
      }
    }

    return reponseSansCache({
      annee,
      trimestres: trimestres.map(({ numero, totalMinutes, presencesConfirmees }) => ({
        numero,
        totalHeures: Number((totalMinutes / 60).toFixed(2)),
        presencesConfirmees,
      })),
    });
  } catch (erreur) {
    console.error("Impossible de calculer le rapport trimestriel.", erreur);
    return reponseSansCache(
      { erreur: "Impossible de charger le rapport trimestriel." },
      500,
    );
  }
}
