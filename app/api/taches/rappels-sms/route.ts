import { timingSafeEqual } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { creerMessageRappel, dateDemainMontreal, normaliserTelephoneE164 } from "@/lib/rappels-sms";
import { envoyerSmsTwilio, ErreurTwilio, verifierConfigurationTwilio } from "@/lib/twilio";
import { Prisma } from "../../../generated/prisma/client";

export const maxDuration = 60;

function autorisationValide(request: Request) {
  const secret = process.env.CRON_SECRET;
  const recu = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!secret || !recu) return false;
  const attendu = Buffer.from(secret);
  const fourni = Buffer.from(recu);
  return attendu.length === fourni.length && timingSafeEqual(attendu, fourni);
}

export async function GET(request: Request) {
  if (!autorisationValide(request)) {
    return Response.json({ erreur: "Accès refusé." }, { status: 401 });
  }

  try {
    verifierConfigurationTwilio();
  } catch {
    return Response.json({ erreur: "Configuration Twilio incomplète." }, { status: 503 });
  }

  const dateCible = dateDemainMontreal();
  const dateQuart = new Date(`${dateCible}T00:00:00Z`);

  try {
    const inscriptions = await prisma.inscription.findMany({
      where: {
        quart: { date: dateQuart },
        benevole: {
          consentement_sms: true,
          consentement_sms_le: { not: null },
          retrait_sms_le: null,
        },
      },
      include: { benevole: true, quart: true },
      orderBy: { date_inscription: "asc" },
    });

    const bilan = { date: dateCible, admissibles: inscriptions.length, envoyes: 0, ignores: 0, echecs: 0 };

    for (const inscription of inscriptions) {
      const destinataire = normaliserTelephoneE164(inscription.benevole.telephone);
      let rappelId: string;

      try {
        const rappel = await prisma.rappelSms.create({
          data: {
            inscription_id: inscription.id,
            quart_id: inscription.quart_id,
            type: "RAPPEL",
            statut: "EN_COURS",
          },
        });
        rappelId = rappel.id;
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          const existant = await prisma.rappelSms.findUnique({
            where: {
              inscription_id_quart_id_type: {
                inscription_id: inscription.id,
                quart_id: inscription.quart_id,
                type: "RAPPEL",
              },
            },
          });
          const relance = existant && await prisma.rappelSms.updateMany({
            where: { id: existant.id, statut: "ECHEC" },
            data: { statut: "EN_COURS", erreur_code: null, twilio_message_sid: null, envoye_le: null },
          });
          if (!existant || !relance || relance.count === 0) {
            bilan.ignores++;
            continue;
          }
          rappelId = existant.id;
        } else {
          throw error;
        }
      }

      if (!destinataire) {
        await prisma.rappelSms.update({
          where: { id: rappelId },
          data: { statut: "ECHEC", erreur_code: "TELEPHONE" },
        });
        bilan.echecs++;
        continue;
      }

      const message = creerMessageRappel({
        date: dateCible,
        heureDebut: inscription.quart.heure_debut.toISOString().slice(11, 16),
        heureFin: inscription.quart.heure_fin.toISOString().slice(11, 16),
        tache: inscription.quart.tache,
      });

      try {
        const sid = await envoyerSmsTwilio({ destinataire, message });
        await prisma.rappelSms.update({
          where: { id: rappelId },
          data: { statut: "ENVOYE", twilio_message_sid: sid, envoye_le: new Date() },
        });
        bilan.envoyes++;
      } catch (error) {
        const code = error instanceof ErreurTwilio ? error.code.slice(0, 20) : "INCONNUE";
        const retrait = code === "21610" || code === "30630";
        await prisma.$transaction([
          prisma.rappelSms.update({
            where: { id: rappelId },
            data: { statut: retrait ? "RETRAIT" : "ECHEC", erreur_code: code },
          }),
          ...(retrait ? [prisma.benevole.update({
            where: { id: inscription.benevole_id },
            data: { consentement_sms: false, retrait_sms_le: new Date() },
          })] : []),
        ]);
        bilan.echecs++;
      }
    }

    return Response.json(bilan, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Erreur tâche rappels SMS :", error);
    return Response.json({ erreur: "Impossible de traiter les rappels SMS." }, { status: 500 });
  }
}
