import { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { creerMessageConfirmation } from "@/lib/rappels-sms";
import { envoyerSmsTwilio, ErreurTwilio } from "@/lib/twilio";

type ConfirmationSms = {
  inscriptionId: string;
  benevoleId: string;
  quartId: string;
  destinataire: string;
  calendrierUrl: string;
};

export async function envoyerConfirmationInscriptionSms(details: ConfirmationSms) {
  let notificationId: string;

  try {
    const notification = await prisma.rappelSms.create({
      data: {
        inscription_id: details.inscriptionId,
        quart_id: details.quartId,
        type: "CONFIRMATION",
        statut: "EN_COURS",
      },
    });
    notificationId = notification.id;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return false;
    }
    console.error("Impossible de créer la confirmation SMS :", error);
    return false;
  }

  try {
    const sid = await envoyerSmsTwilio({
      destinataire: details.destinataire,
      message: creerMessageConfirmation(details.calendrierUrl),
    });
    await prisma.rappelSms.update({
      where: { id: notificationId },
      data: { statut: "ENVOYE", twilio_message_sid: sid, envoye_le: new Date() },
    });
    return true;
  } catch (error) {
    const code = error instanceof ErreurTwilio ? error.code.slice(0, 20) : "INCONNUE";
    const retrait = code === "21610" || code === "30630";
    await prisma.$transaction([
      prisma.rappelSms.update({
        where: { id: notificationId },
        data: { statut: retrait ? "RETRAIT" : "ECHEC", erreur_code: code },
      }),
      ...(retrait ? [prisma.benevole.update({
        where: { id: details.benevoleId },
        data: { consentement_sms: false, retrait_sms_le: new Date() },
      })] : []),
    ]).catch((erreur) => console.error("Impossible de consigner l'échec SMS :", erreur));
    return false;
  }
}
