import { prisma } from "@/lib/prisma";
import { quartPasse } from "@/lib/heure-montreal";
import { Prisma } from "../../../generated/prisma/client";
import { jetonValide, lireJetonGestion } from "@/lib/gestion-inscription";
import { normaliserTelephoneE164 } from "@/lib/rappels-sms";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const texte = (valeur: unknown) => typeof valeur === "string" ? valeur.trim() : "";
const refus = () => Response.json({ erreur: "Inscription introuvable." }, { status: 404 });

async function inscriptionAutorisee(id: string, request: Request) {
  const jeton = lireJetonGestion(request);
  if (!uuid.test(id) || !jeton) return null;
  const inscription = await prisma.inscription.findUnique({
    where: { id },
    include: { benevole: true, quart: true },
  });
  return inscription && jetonValide(jeton, inscription.gestion_token_hash) ? inscription : null;
}

export async function GET(request: Request, contexte: { params: Promise<{ id: string }> }) {
  const { id } = await contexte.params;
  const inscription = await inscriptionAutorisee(id, request);
  if (!inscription) return refus();

  return Response.json({
    id: inscription.id,
    quartId: inscription.quart_id,
    prenom: inscription.benevole.prenom,
    nom: inscription.benevole.nom,
    telephone: inscription.benevole.telephone,
    courriel: inscription.benevole.courriel ?? "",
    consentementSms: inscription.benevole.consentement_sms,
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request, contexte: { params: Promise<{ id: string }> }) {
  const { id } = await contexte.params;
  const jeton = lireJetonGestion(request);
  if (!uuid.test(id) || !jeton || !request.headers.get("content-type")?.startsWith("application/json")) return refus();

  const data = await request.json().catch(() => null);
  const quartId = texte(data?.quartId);
  const prenom = texte(data?.prenom);
  const nom = texte(data?.nom);
  const telephone = texte(data?.telephone);
  const courriel = texte(data?.courriel).toLowerCase() || null;
  const consentementSms = data?.consentementSms;
  const telephoneSms = consentementSms === true ? normaliserTelephoneE164(telephone) : null;
  if (!uuid.test(quartId) || !prenom || prenom.length > 100 || !nom || nom.length > 100 ||
      (!telephone && !courriel) || telephone.length > 20 ||
      (courriel && (courriel.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(courriel))) ||
      typeof consentementSms !== "boolean" || (consentementSms && !telephoneSms)) {
    return Response.json({ erreur: "Vérifie les informations du formulaire." }, { status: 400 });
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const inscription = await tx.inscription.findUnique({
        where: { id },
        include: { benevole: true },
      });
      if (!inscription || !jetonValide(jeton, inscription.gestion_token_hash)) return refus();

      if (quartId !== inscription.quart_id) {
        if (inscription.presence !== null) {
          return Response.json(
            { erreur: "Une présence enregistrée ne peut pas être déplacée." },
            { status: 409 },
          );
        }

        const quart = await tx.quart.findUnique({
          where: { id: quartId },
          include: { _count: { select: { inscriptions: true } } },
        });
        if (!quart) return Response.json({ erreur: "Ce quart n’existe pas." }, { status: 404 });
        if (quartPasse(quart.date)) {
          return Response.json({ erreur: "Ce quart est passé.", code: "QUART_PASSE" }, { status: 409 });
        }
        if (quart._count.inscriptions >= quart.nombre_benevoles_requis) {
          return Response.json({ erreur: "Ce quart est complet." }, { status: 409 });
        }
      }

      await tx.benevole.update({
        where: { id: inscription.benevole_id },
        data: {
          prenom,
          nom,
          telephone: telephoneSms ?? telephone,
          courriel,
          consentement_sms: consentementSms,
          consentement_sms_le: consentementSms
            ? inscription.benevole.consentement_sms
              ? inscription.benevole.consentement_sms_le ?? new Date()
              : new Date()
            : inscription.benevole.consentement_sms_le,
          retrait_sms_le: consentementSms
            ? null
            : inscription.benevole.consentement_sms
              ? new Date()
              : inscription.benevole.retrait_sms_le,
        },
      });
      await tx.inscription.update({ where: { id }, data: { quart_id: quartId } });
      return Response.json({ inscriptionId: id });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) {
      return Response.json({ erreur: "Les données ont changé. Réessaie." }, { status: 409 });
    }
    console.error("Erreur modification inscription :", error);
    return Response.json({ erreur: "Impossible de modifier l’inscription." }, { status: 500 });
  }
}
