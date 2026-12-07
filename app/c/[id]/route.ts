import { creerCalendrierQuart } from "@/lib/calendrier";
import { prisma } from "@/lib/prisma";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, contexte: RouteContext<"/c/[id]">) {
  const { id } = await contexte.params;
  if (!uuid.test(id)) return new Response("Quart introuvable.", { status: 404 });

  const quart = await prisma.quart.findUnique({ where: { id } });
  if (!quart) return new Response("Quart introuvable.", { status: 404 });

  const date = quart.date.toISOString().slice(0, 10);
  const calendrier = creerCalendrierQuart({
    id: quart.id,
    date,
    heureDebut: quart.heure_debut.toISOString().slice(11, 16),
    heureFin: quart.heure_fin.toISOString().slice(11, 16),
    tache: quart.tache,
  });

  return new Response(calendrier, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="quart-panier-solidaire-${date}.ics"`,
      "Cache-Control": "public, max-age=300",
    },
  });
}
