export type Quart = {
  id: string;
  date: string;
  debut: string;
  fin: string;
  tache: string;
  capacite: number;
  benevoles: string[];
};

export const SEMAINE_DEMO = "2026-11-23";

// Données fictives réservées au prototype.
export const BENEVOLES_DEMO = [
  { id: "camille", nom: "Camille Lavoie", disponibilites: "Lundi et jeudi matin", taches: "Tri, préparation" },
  { id: "alex", nom: "Alex Nguyen", disponibilites: "Du lundi au vendredi avant midi", taches: "Tri, accueil" },
  { id: "sacha", nom: "Sacha Roy", disponibilites: "Mardi et vendredi après-midi", taches: "Accueil, distribution" },
  { id: "noa", nom: "Noa Diallo", disponibilites: "Lundi et mardi toute la journée", taches: "Préparation, distribution" },
];

export const QUARTS_DEMO: Quart[] = [
  {
    id: "tri",
    date: "2026-11-23",
    debut: "09:00",
    fin: "12:00",
    tache: "Tri des aliments",
    capacite: 3,
    benevoles: ["camille"],
  },
  {
    id: "distribution",
    date: "2026-11-24",
    debut: "13:00",
    fin: "16:00",
    tache: "Distribution des paniers",
    capacite: 2,
    benevoles: ["sacha", "noa"],
  },
  {
    id: "preparation",
    date: "2026-11-26",
    debut: "09:00",
    fin: "11:00",
    tache: "Préparation des paniers",
    capacite: 2,
    benevoles: [],
  },
  {
    id: "accueil",
    date: "2026-11-30",
    debut: "09:00",
    fin: "11:00",
    tache: "Accueil des bénévoles",
    capacite: 2,
    benevoles: ["alex"],
  },
];
