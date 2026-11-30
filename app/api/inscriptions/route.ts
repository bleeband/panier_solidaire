import { prisma } from "@/lib/prisma";
import { quartPasse } from "@/lib/heure-montreal";
import { Prisma } from "../../generated/prisma/client";
import { creerJetonGestion } from "@/lib/gestion-inscription";

const texte = (valeur: unknown) => typeof valeur === "string" ? valeur.trim() : "";

export async function POST(request: Request) {
    const data = await request.json().catch(() => null);
    const quartId = texte(data?.quartId);
    const prenom = texte(data?.prenom);
    const nom = texte(data?.nom);
    const telephone = texte(data?.telephone);
    const courriel = texte(data?.courriel).toLowerCase() || null;

    if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(quartId) ||
        !prenom || prenom.length > 100 ||
        !nom || nom.length > 100 ||
        (!telephone && !courriel) || telephone.length > 20 ||
        (courriel && (courriel.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(courriel)))
    ) {
        return Response.json({ erreur: "Vérifie les informations du formulaire." }, { status: 400 });
    }

    const nouveauBenevole = {
        prenom,
        nom,
        telephone,
        courriel,
        disponibilites: texte(data.disponibilites) || null,
        taches_preferees: texte(data.taches) || null,
    };
    const gestion = creerJetonGestion();

    // La capacité doit être vérifiée dans la même transaction que l'inscription.
    for (let tentative = 1; tentative <= 3; tentative++) {
        try {
            return await prisma.$transaction(async (tx) => {
                const quart = await tx.quart.findUnique({
                    where: { id: quartId },
                    include: { _count: { select: { inscriptions: true } } },
                });

                if (!quart) {
                    return Response.json({ erreur: "Ce quart n'existe pas." }, { status: 404 });
                }

                if (quartPasse(quart.date)) {
                    return Response.json({ erreur: "Ce quart est passé.", code: "QUART_PASSE" }, { status: 409 });
                }

                if (quart._count.inscriptions >= quart.nombre_benevoles_requis) {
                    return Response.json({ erreur: "Ce quart est complet." }, { status: 409 });
                }

                const inscription = await tx.inscription.create({
                    data: {
                        gestion_token_hash: gestion.hash,
                        quart: { connect: { id: quart.id } },
                        benevole: { create: nouveauBenevole },
                    },
                });

                return Response.json(
                    { inscriptionId: inscription.id, gestionToken: gestion.jeton },
                    { status: 201, headers: { "Cache-Control": "no-store" } },
                );
            }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
        } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError) {
                if (error.code === "P2034" || error.code === "P2002") {
                    if (tentative < 3) continue;
                    const erreur = error.code === "P2002"
                        ? "Tu es déjà inscrit à ce quart."
                        : "Les inscriptions ont changé. Réessaie dans un instant.";
                    return Response.json({ erreur }, { status: 409 });
                }
            }

            console.error("Erreur API inscriptions :", error);
            return Response.json(
                { erreur: "Impossible d'enregistrer l'inscription." },
                { status: 500 },
            );
        }
    }

    return Response.json({ erreur: "Réessaie dans un instant." }, { status: 409 });
}
