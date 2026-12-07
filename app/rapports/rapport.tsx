"use client";

import Image from "next/image";
import Link from "next/link";
import { deconnecter } from "../connexion/actions";
import { useState } from "react";

const afficherHeures = (heures: number) =>
  new Intl.NumberFormat("fr-CA", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(heures);

const echapperPDF = (texte: string) =>
  texte.normalize("NFD").replace(/\p{M}/gu, "").replace(/\s/g, " ")
    .replaceAll("\\", "\\\\").replaceAll("(", "\\(").replaceAll(")", "\\)");

const NOMS_DES_MOIS = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

function nomDuMois(mois: string) {
  const [annee, numero] = mois.split("-");
  return `${NOMS_DES_MOIS[Number(numero) - 1]} ${annee}`;
}

const creerPDF = (periode: string, total: number) => {
  const contenu = [
    "BT",
    "/F1 24 Tf",
    "72 740 Td",
    `(${echapperPDF("Panier Solidaire")}) Tj`,
    "0 -42 Td",
    "/F1 18 Tf",
    `(${echapperPDF("Rapport des heures de benevolat")}) Tj`,
    "0 -52 Td",
    "/F1 13 Tf",
    `(${echapperPDF(periode)}) Tj`,
    "0 -44 Td",
    "/F1 28 Tf",
    `(${echapperPDF(`${afficherHeures(total).replace(",", ".")} heures`)}) Tj`,
    "0 -38 Td",
    "/F1 11 Tf",
    `(${echapperPDF("Total des heures de benevolat confirmees")}) Tj`,
    "ET",
  ].join("\n");

  const objets = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${contenu.length} >>\nstream\n${contenu}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Title (${echapperPDF(`Rapport ${periode}`)}) /Author (${echapperPDF("Panier Solidaire")}) >>`,
  ];

  let document = "%PDF-1.4\n";
  const positions = [0];
  for (const [index, objet] of objets.entries()) {
    positions.push(new TextEncoder().encode(document).length);
    document += `${index + 1} 0 obj\n${objet}\nendobj\n`;
  }

  const positionXref = new TextEncoder().encode(document).length;
  document += `xref\n0 ${objets.length + 1}\n`;
  document += "0000000000 65535 f \n";
  document += positions
    .slice(1)
    .map((position) => `${String(position).padStart(10, "0")} 00000 n \n`)
    .join("");
  document += `trailer\n<< /Size ${objets.length + 1} /Root 1 0 R /Info 6 0 R >>\n`;
  document += `startxref\n${positionXref}\n%%EOF`;

  return new TextEncoder().encode(document);
};

export default function RapportsPage() {
  const [periodePersonnalisee, setPeriodePersonnalisee] = useState(false);
  const [moisDebut, setMoisDebut] = useState("");
  const [moisFin, setMoisFin] = useState("");
  const [totalPeriode, setTotalPeriode] = useState<number | null>(null);
  const [erreurPeriode, setErreurPeriode] = useState("");
  const [messagePeriode, setMessagePeriode] = useState("");
  const [chargement, setChargement] = useState(false);

  const fin = periodePersonnalisee ? moisFin : moisDebut;
  const periode = moisDebut && fin
    ? moisDebut === fin ? nomDuMois(moisDebut) : `${nomDuMois(moisDebut)} à ${nomDuMois(fin)}`
    : "";

  async function chargerPeriode() {
    setErreurPeriode("");
    setMessagePeriode("");
    setChargement(true);
    try {

      const parametres = new URLSearchParams({ debut: moisDebut, fin });
      const reponse = await fetch(`/api/rapports/periode?${parametres}`, { cache: "no-store" });
      const donnees = await reponse.json();

      if (!reponse.ok) {
        setTotalPeriode(null);
        setErreurPeriode(donnees.erreur);
        return null;
      }
      setTotalPeriode(donnees.totalHeures);
      return donnees.totalHeures;

    } catch {
      setTotalPeriode(null);
      setErreurPeriode("Impossible de charger le rapport.");
      return null;
    } finally {
      setChargement(false);
    }
  }

  async function telechargerPeriode() {
    const total = await chargerPeriode();
    if (total === null) {
      return;
    }

    const fichier = creerPDF(periode, total);
    const url = URL.createObjectURL(new Blob([fichier], { type: "application/pdf" }));
    const lien = document.createElement("a");
    lien.href = url;
    lien.download = `rapport-heures-${moisDebut === fin ? moisDebut : `${moisDebut}-a-${fin}`}.pdf`;
    lien.click();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessagePeriode("Le rapport de " + periode + " a été généré.");
  }

  function effacerResultat() {
    setTotalPeriode(null);
    setMessagePeriode("");
    setErreurPeriode("");
  }

  return (
    <main>
      <header className="entete">
        <Link className="marque" href="/" aria-label="Panier Solidaire — accueil">
          <Image
            className="marque-logo"
            src="/panier-solidaire-logo.png"
            alt=""
            width={40}
            height={40}
            priority
          />
          Panier Solidaire
        </Link>
        <nav className="nav-principale" aria-label="Navigation principale">
          <Link href="/">Espace bénévole</Link>
          <strong>Rapports</strong>
          <form action={deconnecter}>
            <button className="secondaire" type="submit">Déconnexion</button>
          </form>
        </nav>
      </header>

      <div className="contenu contenu-rapport">
        <section className="intro intro-rapport">
          <div>
            <p className="surtitre">Espace direction</p>
            <h1>Rapport des heures de bénévolat.</h1>
            <p>
              Choisis une période, consulte le total des heures et produis un
              document sans détail nominatif pour les bailleurs de fonds.
            </p>
          </div>
        </section>

        <section className="panneau-rapport" aria-labelledby="rapport-periode">
          <div className="controle-trimestre">
            <label htmlFor="type-periode">Période du rapport</label>
            <select
              id="type-periode"
              value={periodePersonnalisee ? "personnalisee" : "mois"}
              disabled={chargement}
              onChange={(event) => {
                setPeriodePersonnalisee(event.target.value === "personnalisee");
                effacerResultat();
              }}
            >
              <option value="mois">Un mois</option>
              <option value="personnalisee">Période personnalisée</option>
            </select>
            <label htmlFor="mois-debut">{periodePersonnalisee ? "Mois de début" : "Mois"}</label>
            <input
              id="mois-debut"
              type="month"
              min="2000-01"
              max="2099-12"
              placeholder="AAAA-MM"
              value={moisDebut}
              disabled={chargement}
              onChange={(event) => {
                setMoisDebut(event.target.value);
                effacerResultat();
              }}
            />
            {periodePersonnalisee ? (
              <>
                <label htmlFor="mois-fin">Mois de fin</label>
                <input
                  id="mois-fin"
                  type="month"
                  min={moisDebut || "2000-01"}
                  max="2099-12"
                  placeholder="AAAA-MM"
                  value={moisFin}
                  disabled={chargement}
                  onChange={(event) => {
                    setMoisFin(event.target.value);
                    effacerResultat();
                  }}
                />
              </>
            ) : null}
            <button className="secondaire" type="button" onClick={chargerPeriode} disabled={periode === "" || chargement}>
              Calculer
            </button>
          </div>

          <div className="total-heures" aria-live="polite">
            <p>{totalPeriode === null ? "Total des heures confirmées" : `Total confirmé · ${periode}`}</p>
            <h2 id="rapport-periode">
              {totalPeriode === null ? "—" : afficherHeures(totalPeriode)} <span>heures</span>
            </h2>
            {periodePersonnalisee ? <p>Période de 12 mois maximum.</p> : null}
          </div>

          <button className="primaire bouton-pdf" type="button" onClick={telechargerPeriode} disabled={periode === "" || chargement}>
            Télécharger le rapport PDF de la période
          </button>
          {erreurPeriode ? (
            <div className="etat-rapport" role="alert">
              <p>{erreurPeriode}</p>
            </div>
          ) : null}
          {messagePeriode ? (
            <p className="message" role="status">
              {messagePeriode}
            </p>
          ) : null}
          <p className="note-confidentialite">
            Le rapport exporté contient seulement la période et le total.
          </p>
        </section>
      </div>
    </main>
  );
}
