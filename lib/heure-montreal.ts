// Date et heure locales de Montréal, comparables sous la forme AAAA-MM-JJTHH:mm.
export function heureMontreal(date = new Date()) {
  const parties = new Intl.DateTimeFormat("fr-CA", {
    timeZone: "America/Toronto",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const valeur = (type: Intl.DateTimeFormatPartTypes) => parties.find((partie) => partie.type === type)?.value;
  return `${valeur("year")}-${valeur("month")}-${valeur("day")}T${valeur("hour")}:${valeur("minute")}`;
}

// Le champ Prisma @db.Date représente une date civile à minuit UTC.
export function debutJourMontreal(maintenant = new Date()) {
  return new Date(heureMontreal(maintenant).slice(0, 10) + "T00:00:00Z");
}

export function quartPasse(date: Date, maintenant = new Date()) {
  return date < debutJourMontreal(maintenant);
}
