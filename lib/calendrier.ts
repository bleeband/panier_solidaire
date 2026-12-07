type QuartCalendrier = {
  id: string;
  date: string;
  heureDebut: string;
  heureFin: string;
  tache: string;
};

const compactDate = (valeur: string) => valeur.replaceAll("-", "");
const compactHeure = (valeur: string) => valeur.replaceAll(":", "") + "00";

function echapperIcs(valeur: string) {
  return valeur
    .replaceAll("\\", "\\\\")
    .replaceAll("\n", "\\n")
    .replaceAll(",", "\\,")
    .replaceAll(";", "\\;");
}

function horodatageIcs(date: Date) {
  return date.toISOString().replaceAll("-", "").replaceAll(":", "").replace(/\.\d{3}Z$/, "Z");
}

export function creerCalendrierQuart(quart: QuartCalendrier, maintenant = new Date()) {
  const jour = compactDate(quart.date);
  const debut = compactHeure(quart.heureDebut);
  const fin = compactHeure(quart.heureFin);

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Panier Solidaire//Quarts benevoles//FR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:quart-${quart.id}@paniersolidaire`,
    `DTSTAMP:${horodatageIcs(maintenant)}`,
    `DTSTART;TZID=America/Toronto:${jour}T${debut}`,
    `DTEND;TZID=America/Toronto:${jour}T${fin}`,
    `SUMMARY:${echapperIcs(`Panier solidaire - ${quart.tache}`)}`,
    "DESCRIPTION:Quart de benevolat confirme.",
    "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
