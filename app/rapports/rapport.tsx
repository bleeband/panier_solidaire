"use client";

import Image from "next/image";
import Link from "next/link";
import { deconnecter } from "../connexion/actions";
import { useState } from "react";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

/**
 * Formate un nombre d'heures en texte lisible (ex: 12,5)
 * @param {number} heures - Nombre d'heures a afficher
 * @returns {string} Texte formate selon la locale fr-CA
 */
const afficherHeures = (heures: number) =>
  new Intl.NumberFormat("fr-CA", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(heures);

const NOMS_DES_MOIS = [
  "janvier", "fevrier", "mars", "avril", "mai", "juin",
  "juillet", "aout", "septembre", "octobre", "novembre", "decembre",
];

/**
 * Convertit un code mois "AAAA-MM" en texte lisible (ex: "janvier 2026")
 */
function nomDuMois(mois: string) {
  const [annee, numero] = mois.split("-");
  return `${NOMS_DES_MOIS[Number(numero) - 1]} ${annee}`;
}

/** Capitalize la premiere lettre */
function majuscule(texte: string) {
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

type DetailMois = { mois: string; heures: number };

/**
 * Genere un PDF enrichi avec logo, total et detail par mois via pdf-lib
 * @param {string} periode - Texte de la periode (ex: "janvier 2026 a decembre 2026")
 * @param {number} total - Total des heures pour la periode
 * @param {DetailMois[]} detailsMois - Detail des heures par mois
 */
async function creerPDF(periode: string, total: number, detailsMois: DetailMois[]) {
  const doc = await PDFDocument.create();
  const helvetica = await doc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await doc.embedFont(StandardFonts.HelveticaBold);

  // Charger et embarquer le logo
  const logoReponse = await fetch("/panier-solidaire-logo.png");
  const logoOctets = new Uint8Array(await logoReponse.arrayBuffer());
  const logoImage = await doc.embedPng(logoOctets);
  const logoTaille = logoImage.scaleToFit(60, 60);

  const page = doc.addPage([612, 792]);
  const vert = rgb(0.14, 0.36, 0.17);
  const gris = rgb(0.4, 0.4, 0.4);
  const grisClair = rgb(0.93, 0.93, 0.93);
  let y = 740;

  // -- En-tete : logo + nom de l'organisme --
  page.drawImage(logoImage, { x: 50, y: y - logoTaille.height + 10, width: logoTaille.width, height: logoTaille.height });
  page.drawText("Panier Solidaire", { x: 50 + logoTaille.width + 12, y: y - 8, size: 22, font: helveticaBold, color: vert });
  page.drawText("Banque alimentaire", { x: 50 + logoTaille.width + 12, y: y - 28, size: 11, font: helvetica, color: gris });

  // Ligne de separation
  y -= logoTaille.height + 20;
  page.drawLine({ start: { x: 50, y }, end: { x: 562, y }, thickness: 1, color: grisClair });

  // -- Titre du rapport --
  y -= 35;
  page.drawText("Rapport des heures de benevolat", { x: 50, y, size: 18, font: helveticaBold, color: rgb(0.1, 0.1, 0.1) });

  // -- Periode --
  y -= 28;
  page.drawText(`Periode : ${periode}`, { x: 50, y, size: 12, font: helvetica, color: gris });

  // -- Date de generation --
  y -= 20;
  const maintenant = new Date();
  const dateGeneration = maintenant.toLocaleDateString("fr-CA", { year: "numeric", month: "long", day: "numeric" });
  page.drawText(`Genere le ${dateGeneration}`, { x: 50, y, size: 10, font: helvetica, color: gris });

  // -- Bloc total --
  y -= 45;
  page.drawRectangle({ x: 50, y: y - 50, width: 512, height: 70, color: rgb(0.95, 0.98, 0.95), borderColor: vert, borderWidth: 1 });
  page.drawText("Total des heures de benevolat confirmees", { x: 65, y: y - 5, size: 11, font: helvetica, color: gris });
  page.drawText(`${afficherHeures(total).replace(",", ".")} heures`, { x: 65, y: y - 35, size: 28, font: helveticaBold, color: vert });

  // -- Detail par mois (si plusieurs mois) --
  if (detailsMois.length > 1) {
    y -= 100;
    page.drawText("Detail par mois", { x: 50, y, size: 14, font: helveticaBold, color: rgb(0.1, 0.1, 0.1) });
    y -= 8;
    page.drawLine({ start: { x: 50, y }, end: { x: 562, y }, thickness: 0.5, color: grisClair });

    // En-tete du tableau
    y -= 22;
    page.drawText("Mois", { x: 60, y, size: 10, font: helveticaBold, color: gris });
    page.drawText("Heures", { x: 460, y, size: 10, font: helveticaBold, color: gris });
    y -= 5;
    page.drawLine({ start: { x: 50, y }, end: { x: 562, y }, thickness: 0.5, color: grisClair });

    // Lignes du tableau
    for (let i = 0; i < detailsMois.length; i++) {
      const detail = detailsMois[i];
      y -= 22;

      // Fond alterne pour lisibilite
      if (i % 2 === 0) {
        page.drawRectangle({ x: 50, y: y - 5, width: 512, height: 22, color: rgb(0.97, 0.97, 0.97) });
      }

      page.drawText(majuscule(nomDuMois(detail.mois)), { x: 60, y, size: 11, font: helvetica, color: rgb(0.15, 0.15, 0.15) });
      const texteHeures = `${afficherHeures(detail.heures).replace(",", ".")} h`;
      const largeurHeures = helvetica.widthOfTextAtSize(texteHeures, 11);
      page.drawText(texteHeures, { x: 510 - largeurHeures, y, size: 11, font: helvetica, color: rgb(0.15, 0.15, 0.15) });
    }

    y -= 5;
    page.drawLine({ start: { x: 50, y }, end: { x: 562, y }, thickness: 1, color: vert });

    // Ligne total en bas du tableau
    y -= 22;
    page.drawText("Total", { x: 60, y, size: 11, font: helveticaBold, color: vert });
    const texteTotal = `${afficherHeures(total).replace(",", ".")} h`;
    const largeurTotal = helveticaBold.widthOfTextAtSize(texteTotal, 11);
    page.drawText(texteTotal, { x: 510 - largeurTotal, y, size: 11, font: helveticaBold, color: vert });
  }

  // -- Pied de page --
  page.drawLine({ start: { x: 50, y: 50 }, end: { x: 562, y: 50 }, thickness: 0.5, color: grisClair });
  page.drawText("Ce rapport ne contient aucun detail nominatif.", { x: 50, y: 35, size: 8, font: helvetica, color: gris });
  page.drawText("Panier Solidaire", { x: 460, y: 35, size: 8, font: helvetica, color: gris });

  doc.setTitle(`Rapport ${periode}`);
  doc.setAuthor("Panier Solidaire");

  return await doc.save();
}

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
      return { totalHeures: donnees.totalHeures as number, detailsMois: (donnees.detailsMois ?? []) as DetailMois[] };

    } catch {
      setTotalPeriode(null);
      setErreurPeriode("Impossible de charger le rapport.");
      return null;
    } finally {
      setChargement(false);
    }
  }

  async function telechargerPeriode() {
    const resultat = await chargerPeriode();
    if (resultat === null) {
      return;
    }

    const fichier = await creerPDF(periode, resultat.totalHeures, resultat.detailsMois);
    const url = URL.createObjectURL(new Blob([fichier.buffer as ArrayBuffer], { type: "application/pdf" }));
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
