const TELEPHONE_E164 = /^\+[1-9]\d{7,14}$/;

export function normaliserTelephoneE164(valeur: string) {
  const nettoye = valeur.trim().replace(/[\s().-]/g, "");
  if (TELEPHONE_E164.test(nettoye)) return nettoye;
  if (/^\d{10}$/.test(nettoye)) return `+1${nettoye}`;
  if (/^1\d{10}$/.test(nettoye)) return `+${nettoye}`;
  return null;
}

export function dateMontreal(date = new Date()) {
  const parties = new Intl.DateTimeFormat("fr-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const valeur = (type: Intl.DateTimeFormatPartTypes) =>
    parties.find((partie) => partie.type === type)?.value ?? "";
  return `${valeur("year")}-${valeur("month")}-${valeur("day")}`;
}

export function dateDemainMontreal(maintenant = new Date()) {
  const [annee, mois, jour] = dateMontreal(maintenant).split("-").map(Number);
  return new Date(Date.UTC(annee, mois - 1, jour + 1, 12)).toISOString().slice(0, 10);
}

type DetailsQuart = {
  date: string;
  heureDebut: string;
  heureFin: string;
  tache: string;
};

export function creerMessageRappel(quart: DetailsQuart) {
  const tache = quart.tache.trim().replace(/\s+/g, " ").slice(0, 40);
  return `Panier solidaire : rappel de ton quart demain (${quart.date}), ${quart.heureDebut}-${quart.heureFin}, ${tache}. Réponds STOP pour te désabonner.`;
}

export function creerMessageConfirmation(calendrierUrl: string) {
  return `Panier solidaire: inscription confirmee. Calendrier: ${calendrierUrl} STOP=fin.`;
}
