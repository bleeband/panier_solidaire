import { lireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Prisma } from "../../generated/prisma/client";

const reponse = (donnees: unknown, status = 200) =>
  Response.json(donnees, { status, headers: { "Cache-Control": "no-store" } });

export async function GET() {
  const role = await lireRole();
  if (!role) return reponse({ erreur: "Connexion requise." }, 401);
  if (role !== "secretaire") return reponse({ erreur: "Accès refusé." }, 403);

  try {
    const [quarts, benevoles] = await Promise.all([
      prisma.quart.findMany({
        orderBy: [{ date: "asc" }, { heure_debut: "asc" }],
        include: { inscriptions: { select: { id: true, benevole_id: true, presence: true } } },
      }),
      prisma.benevole.findMany({
        orderBy: [{ nom: "asc" }, { prenom: "asc" }],
        select: { id: true, nom: true, prenom: true, disponibilites: true, taches_preferees: true },
      }),
    ]);

    return reponse({
      quarts: quarts.map((quart) => ({
        id: quart.id,
        date: quart.date.toISOString().slice(0, 10),
        debut: quart.heure_debut.toISOString().slice(11, 16),
        fin: quart.heure_fin.toISOString().slice(11, 16),
        tache: quart.tache,
        capacite: quart.nombre_benevoles_requis,
        benevoles: quart.inscriptions.map((inscription) => inscription.benevole_id),
        presences: quart.inscriptions,
      })),
      benevoles: benevoles.map((benevole) => ({
        id: benevole.id,
        nom: `${benevole.prenom} ${benevole.nom}`,
        disponibilites: benevole.disponibilites ?? "Non précisées",
        taches: benevole.taches_preferees ?? "Non précisées",
      })),
    });
  } catch (error) {
    console.error("Erreur API coordination :", error);
    return reponse({ erreur: "Impossible de récupérer les horaires." }, 500);
  }
}

// Le formulaire envoie aussi le quart avant modification pour détecter un horaire périmé.
type QuartEdition = {
  id: string;
  date: string;
  debut: string;
  fin: string;
  tache: string;
  capacite: number;
  benevoles: string[];
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const heure = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function champsQuartValides(valeur: unknown): valeur is Omit<QuartEdition, "id"> {
  if (!valeur || typeof valeur !== "object") return false;
  const q = valeur as QuartEdition;
  if (typeof q.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(q.date)) return false;
  const date = new Date(q.date + "T00:00:00Z");
  return !isNaN(date.getTime()) && date.toISOString().slice(0, 10) === q.date &&
    typeof q.debut === "string" && heure.test(q.debut) &&
    typeof q.fin === "string" && heure.test(q.fin) && q.debut < q.fin &&
    typeof q.tache === "string" && q.tache.trim().length > 0 && q.tache.length <= 100 &&
    Number.isInteger(q.capacite) && q.capacite > 0 && q.capacite <= 2147483647 &&
    Array.isArray(q.benevoles) && q.benevoles.every((id) => typeof id === "string" && uuid.test(id)) &&
    new Set(q.benevoles).size === q.benevoles.length;
}

function quartValide(valeur: unknown): valeur is QuartEdition {
  return champsQuartValides(valeur) &&
    typeof (valeur as QuartEdition).id === "string" && uuid.test((valeur as QuartEdition).id);
}

export async function PATCH(request: Request) {
  const role = await lireRole();
  if (!role) return reponse({ erreur: "Connexion requise." }, 401);
  if (role !== "secretaire") return reponse({ erreur: "Accès refusé." }, 403);

  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return reponse({ erreur: "Données invalides." }, 400);
  }

  const data = await request.json().catch(() => null);
  const quart = data?.quart;
  const original = data?.original;

  if (!quartValide(quart) || !quartValide(original) || quart.id !== original.id ||
      quart.capacite < quart.benevoles.length) {
    return reponse({ erreur: "Vérifie les informations et la capacité du quart." }, 400);
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const actuel = await tx.quart.findUnique({
        where: { id: quart.id },
        include: { inscriptions: true },
      });
      if (!actuel) return reponse({ erreur: "Ce quart n'existe plus." }, 404);

      const inscrits = actuel.inscriptions.map((i) => i.benevole_id);
      if (actuel.date.toISOString().slice(0, 10) !== original.date ||
          actuel.heure_debut.toISOString().slice(11, 16) !== original.debut ||
          actuel.heure_fin.toISOString().slice(11, 16) !== original.fin ||
          actuel.tache !== original.tache ||
          actuel.nombre_benevoles_requis !== original.capacite ||
          inscrits.length !== original.benevoles.length ||
          inscrits.some((id) => !original.benevoles.includes(id))) {
        return reponse({ erreur: "Le quart a changé. Annule et actualise l'horaire." }, 409);
      }

      const ajouts = quart.benevoles.filter((id) => !inscrits.includes(id));
      const retraits = actuel.inscriptions.filter((i) => !quart.benevoles.includes(i.benevole_id));

      // Ne pas effacer une présence déjà enregistrée ni changer ses heures.
      if (retraits.some((i) => i.presence !== null) ||
          (actuel.inscriptions.some((i) => i.presence !== null) &&
           (quart.date !== original.date || quart.debut !== original.debut || quart.fin !== original.fin))) {
        return reponse({ erreur: "Une présence est déjà enregistrée pour ce quart." }, 409);
      }

      if (ajouts.length && await tx.benevole.count({ where: { id: { in: ajouts } } }) !== ajouts.length) {
        return reponse({ erreur: "Un bénévole n'existe plus." }, 400);
      }

      await tx.quart.update({
        where: { id: quart.id },
        data: {
          date: new Date(quart.date + "T00:00:00Z"),
          heure_debut: new Date("1970-01-01T" + quart.debut + ":00Z"),
          heure_fin: new Date("1970-01-01T" + quart.fin + ":00Z"),
          tache: quart.tache.trim(),
          nombre_benevoles_requis: quart.capacite,
        },
      });

      if (retraits.length) {
        await tx.inscription.deleteMany({ where: { id: { in: retraits.map((i) => i.id) } } });
      }
      if (ajouts.length) {
        await tx.inscription.createMany({
          data: ajouts.map((id) => ({ quart_id: quart.id, benevole_id: id })),
        });
      }

      return reponse({ message: "Quart enregistré." });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2034", "P2002", "P2003", "P2025"].includes(error.code)) {
      return reponse({ erreur: "Le quart a changé. Annule et actualise l'horaire." }, 409);
    }
    console.error("Erreur modification quart :", error);
    return reponse({ erreur: "Impossible d'enregistrer le quart." }, 500);
  }
}

export async function POST(request: Request) {
  const role = await lireRole();
  if (!role) return reponse({ erreur: "Connexion requise." }, 401);
  if (role !== "secretaire") return reponse({ erreur: "Accès refusé." }, 403);

  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return reponse({ erreur: "Données invalides." }, 400);
  }
  const data = await request.json().catch(() => null);
  const quart = data?.quart;
  if (!champsQuartValides(quart) || quart.benevoles.length !== 0) {
    return reponse({ erreur: "Vérifie les informations du nouveau quart." }, 400);
  }

  try {
    const nouveau = await prisma.quart.create({
      data: {
        date: new Date(quart.date + "T00:00:00Z"),
        heure_debut: new Date("1970-01-01T" + quart.debut + ":00Z"),
        heure_fin: new Date("1970-01-01T" + quart.fin + ":00Z"),
        tache: quart.tache.trim(),
        nombre_benevoles_requis: quart.capacite,
      },
    });
    return reponse({ id: nouveau.id, message: "Quart créé." }, 201);
  } catch (error) {
    console.error("Erreur création quart :", error);
    return reponse({ erreur: "Impossible de créer le quart." }, 500);
  }
}

export async function DELETE(request: Request) {
  const role = await lireRole();
  if (!role) return reponse({ erreur: "Connexion requise." }, 401);
  if (role !== "secretaire") return reponse({ erreur: "Accès refusé." }, 403);

  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return reponse({ erreur: "Données invalides." }, 400);
  }
  const data = await request.json().catch(() => null);
  if (typeof data?.id !== "string" || !uuid.test(data.id)) {
    return reponse({ erreur: "Quart invalide." }, 400);
  }

  try {
    const resultat = await prisma.quart.deleteMany({
      where: { id: data.id, inscriptions: { none: {} } },
    });
    if (!resultat.count) {
      return reponse({ erreur: "Ce quart n'existe plus ou contient des inscriptions. Actualise l'horaire." }, 409);
    }
    return reponse({ message: "Quart supprimé." });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2003", "P2034", "P2025"].includes(error.code)) {
      return reponse({ erreur: "Le quart a changé. Actualise l'horaire." }, 409);
    }
    console.error("Erreur suppression quart :", error);
    return reponse({ erreur: "Impossible de supprimer le quart." }, 500);
  }
}
