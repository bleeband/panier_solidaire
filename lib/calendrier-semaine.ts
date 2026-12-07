type QuartCalendrier = {
  date: string;
  debut: string;
};

const dateUTC = (date: string) => new Date(`${date}T00:00:00Z`);

export function ajouterJours(date: string, jours: number) {
  const jour = dateUTC(date);
  jour.setUTCDate(jour.getUTCDate() + jours);
  return jour.toISOString().slice(0, 10);
}

export function construireCalendrierSemaine<T extends QuartCalendrier>(debutSemaine: string, quarts: T[]) {
  if (!debutSemaine) return [];

  const finSemaine = ajouterJours(debutSemaine, 6);
  const quartsParJour = new Map<string, T[]>();
  const quartsVisibles = quarts
    .filter((quart) => quart.date >= debutSemaine && quart.date <= finSemaine)
    .sort((a, b) => a.date.localeCompare(b.date) || a.debut.localeCompare(b.debut));

  for (const quart of quartsVisibles) {
    const liste = quartsParJour.get(quart.date);
    if (liste) liste.push(quart);
    else quartsParJour.set(quart.date, [quart]);
  }

  return Array.from({ length: 7 }, (_, index) => {
    const date = ajouterJours(debutSemaine, index);
    return { date, quarts: quartsParJour.get(date) ?? [] };
  });
}
