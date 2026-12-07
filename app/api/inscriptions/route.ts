import { prisma } from "@/lib/prisma";
import { quartPasse } from "@/lib/heure-montreal";
import { Prisma } from "../../generated/prisma/client";
import { creerJetonGestion } from "@/lib/gestion-inscription";
import { normaliserTelephoneE164 } from "@/lib/rappels-sms";
import { envoyerConfirmationInscriptionSms } from "@/lib/confirmation-inscription-sms";

const texte = (valeur: unknown) => typeof valeur === "string" ? valeur.trim() : "";

function urlCalendrier(request: Request, quartId: string) {
    const origineConfiguree = process.env.APP_URL?.trim();
    if (origineConfiguree) {
        try {
            const url = new URL(origineConfiguree);
            if (url.protocol === "https:" || (process.env.NODE_ENV !== "production" && url.protocol === "http:")) {
                return new URL(`/c/${quartId}`, url).toString();
            }
        } catch {
            return null;
        }
    }
    return process.env.NODE_ENV === "production" ? null : new URL(`/c/${quartId}`, request.url).toString();
}

export async function POST(request: Request) {
    const data = await request.json().catch(() => null);
    const quartId = texte(data?.quartId);
    const prenom = texte(data?.prenom);
    const nom = texte(data?.nom);
    const telephone = texte(data?.telephone);
    const courriel = texte(data?.courriel).toLowerCase() || null;
    const consentementSms = data?.consentementSms;
    const telephoneSms = consentementSms === true ? normaliserTelephoneE164(telephone) : null;

    if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(quartId) ||
        !prenom || prenom.length > 100 ||
        !nom || nom.length > 100 ||
        (!telephone && !courriel) || telephone.length > 20 ||
        (courriel && (courriel.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(courriel))) ||
        typeof consentementSms !== "boolean" || (consentementSms && !telephoneSms)
    ) {
        return Response.json({ erreur: "Vérifie les informations du formulaire." }, { status: 400 });
    }

    const nouveauBenevole = {
        prenom,
        nom,
        telephone: telephoneSms ?? telephone,
        courriel,
        consentement_sms: consentementSms,
        consentement_sms_le: consentementSms ? new Date() : null,
        retrait_sms_le: null,
    };
    const gestion = creerJetonGestion();

    // La capacité doit être vérifiée dans la même transaction que l'inscription.
    for (let tentative = 1; tentative <= 3; tentative++) {
        try {
            const resultat = await prisma.$transaction(async (tx) => {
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

                return {
                    inscriptionId: inscription.id,
                    benevoleId: inscription.benevole_id,
                };
            }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

            if (resultat instanceof Response) return resultat;

            const calendrierUrl = urlCalendrier(request, quartId);
            const smsConfirmation = Boolean(
                consentementSms && telephoneSms && calendrierUrl &&
                await envoyerConfirmationInscriptionSms({
                    inscriptionId: resultat.inscriptionId,
                    benevoleId: resultat.benevoleId,
                    quartId,
                    destinataire: telephoneSms,
                    calendrierUrl,
                }),
            );

            return Response.json(
                { inscriptionId: resultat.inscriptionId, gestionToken: gestion.jeton, smsConfirmation },
                { status: 201, headers: { "Cache-Control": "no-store" } },
            );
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
