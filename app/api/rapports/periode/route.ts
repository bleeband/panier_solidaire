import { lireRole } from "@/lib/auth";
import { heureMontreal } from "@/lib/heure-montreal";
import { prisma } from "@/lib/prisma";

const formatMois = /^20\d\d-(0[1-9]|1[0-2])$/;
const reponseSansCache = (corps: unknown, status = 200) =>
  Response.json(corps, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  const role = await lireRole();
  if (!role) return reponseSansCache({ erreur: "Connexion requise." }, 401);
  if (role !== "direction") return reponseSansCache({ erreur: "Accès refusé." }, 403);

  const parametres = new URL(request.url).searchParams;
  const debut = parametres.get("debut") ?? "";
  const fin = parametres.get("fin") ?? "";

  if (!formatMois.test(debut) || !formatMois.test(fin)) {
    return reponseSansCache({ erreur: "Choisis un mois de début et un mois de fin valides (AAAA-MM)." }, 400);
  }

  if (fin < debut) {
    return reponseSansCache({ erreur: "Choisis un mois de fin égal ou postérieur au mois de début." }, 400);
  }

  const [anneeDebut, moisDebut] = debut.split("-").map(Number);
  const [anneeFin, moisFin] = fin.split("-").map(Number);
  const nombreDeMois = (anneeFin - anneeDebut) * 12 + moisFin - moisDebut + 1;

  if (nombreDeMois > 12) {
    return reponseSansCache({ erreur: "La période ne peut pas dépasser 12 mois." }, 400);
  }

  const dateDebut = new Date(Date.UTC(anneeDebut, moisDebut - 1, 1));
  const dateApresFin = new Date(Date.UTC(anneeFin, moisFin, 1));
  const [jourLocal, heureLocale] = heureMontreal().split("T");
  const aujourdHui = new Date(`${jourLocal}T00:00:00Z`);
  const heureLimite = new Date(`1970-01-01T${heureLocale}:00Z`);

  try {
    const inscriptions = await prisma.inscription.findMany({
      where: {
        presence: true,
        quart: {
          date: { gte: dateDebut, lt: dateApresFin },
          OR: [
            { date: { lt: aujourdHui } },
            { date: aujourdHui, heure_fin: { lte: heureLimite } },
          ],
        },
      },
      select: { quart: { select: { date: true, heure_debut: true, heure_fin: true } } },
    });

    let totalMinutes = 0;
    const minutesParMois: Record<string, number> = {};

    for (const { quart } of inscriptions) {
      const minutesDebut = quart.heure_debut.getUTCHours() * 60 + quart.heure_debut.getUTCMinutes();
      const minutesFin = quart.heure_fin.getUTCHours() * 60 + quart.heure_fin.getUTCMinutes();
      const duree = Math.max(0, minutesFin - minutesDebut);
      totalMinutes += duree;

      const cleMois = `${quart.date.getUTCFullYear()}-${String(quart.date.getUTCMonth() + 1).padStart(2, "0")}`;
      minutesParMois[cleMois] = (minutesParMois[cleMois] ?? 0) + duree;
    }

    const detailsMois = Object.entries(minutesParMois)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([mois, minutes]) => ({ mois, heures: Number((minutes / 60).toFixed(2)) }));

    return reponseSansCache({ debut, fin, totalHeures: Number((totalMinutes / 60).toFixed(2)), detailsMois });
  } catch (erreur) {
    console.error("Impossible de calculer le rapport de la période.", erreur);
    return reponseSansCache({ erreur: "Impossible de charger le rapport." }, 500);
  }
}
