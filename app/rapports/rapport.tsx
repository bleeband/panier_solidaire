"use client";

import Link from "next/link";
import { deconnecter } from "../connexion/actions";
import { useEffect, useState } from "react";

type Trimestre = {
  id: string;
  annee: number;
  numero: 1 | 2 | 3 | 4;
  libelle: string;
};

type TotalTrimestriel = {
  numero: Trimestre["numero"];
  totalHeures: number;
  presencesConfirmees: number;
};

type ReponseRapport = {
  annee: number;
  trimestres: TotalTrimestriel[];
};

function trimestresPour(annee: number): Trimestre[] {
  return [1, 2, 3, 4].map((numero) => ({
    id: `${annee}-T${numero}`,
    annee,
    numero: numero as Trimestre["numero"],
    libelle: `Trimestre ${numero} — ${annee}`,
  }));
}

const afficherHeures = (heures: number) =>
  new Intl.NumberFormat("fr-CA", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(heures);

const echapperPDF = (texte: string) =>
  texte.replaceAll("\\", "\\\\").replaceAll("(", "\\(").replaceAll(")", "\\)");

const creerPDF = (trimestre: Trimestre, total: number) => {
  const contenu = [
    "BT",
    "/F1 24 Tf",
    "72 740 Td",
    `(${echapperPDF("Panier Solidaire")}) Tj`,
    "0 -42 Td",
    "/F1 18 Tf",
    `(${echapperPDF("Rapport trimestriel des heures")}) Tj`,
    "0 -52 Td",
    "/F1 13 Tf",
    `(${echapperPDF(`Trimestre ${trimestre.numero} - ${trimestre.annee}`)}) Tj`,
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
    `<< /Title (${echapperPDF(`Rapport ${trimestre.id}`)}) /Author (${echapperPDF("Panier Solidaire")}) >>`,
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

export default function RapportsPage({ annee: anneeCourante, trimestreInitial }: { annee: number; trimestreInitial: number }) {
  const [annee, setAnnee] = useState(anneeCourante);
  const annees = Array.from({ length: Math.min(anneeCourante, 2100) - 2000 + 1 }, (_, index) => Math.min(anneeCourante, 2100) - index);
  const TRIMESTRES = trimestresPour(annee);
  const [trimestreId, setTrimestreId] = useState(`${annee}-T${trimestreInitial}`);
  const [totaux, setTotaux] = useState<TotalTrimestriel[] | null>(null);
  const [erreur, setErreur] = useState("");
  const [message, setMessage] = useState("");
  const [rafraichissement, setRafraichissement] = useState(0);
  const [exportation, setExportation] = useState(false);

  useEffect(() => {
    const controleur = new AbortController();

    const chargerRapport = async () => {
      setErreur("");

      try {
        const reponse = await fetch(`/api/rapports/trimestriels?annee=${annee}`, {
          cache: "no-store",
          signal: controleur.signal,
        });
        const corps = (await reponse.json()) as ReponseRapport & { erreur?: string };

        if (!reponse.ok || corps.annee !== annee || corps.trimestres?.length !== 4) {
          throw new Error(corps.erreur ?? "Réponse invalide du serveur.");
        }

        if (!controleur.signal.aborted) setTotaux(corps.trimestres);
      } catch (cause) {
        if (controleur.signal.aborted || (cause instanceof DOMException && cause.name === "AbortError")) return;
        setTotaux(null);
        setErreur(
          cause instanceof Error
            ? cause.message
            : "Impossible de charger le rapport trimestriel.",
        );
      }
    };

    void chargerRapport();
    return () => controleur.abort();
  }, [rafraichissement, annee]);

  const trimestre =
    TRIMESTRES.find((option) => option.id === trimestreId) ?? TRIMESTRES[0];
  const total =
    totaux?.find((option) => option.numero === trimestre.numero)?.totalHeures ?? 0;
  const maximum = Math.max(...(totaux?.map((option) => option.totalHeures) ?? [0]), 1);
  const chargement = !totaux && !erreur;

  const telecharger = async () => {
    if (!totaux || exportation) return;
    setExportation(true);
    setMessage("");

    // Vérifier à nouveau la session avant chaque export.
    try {
      const reponse = await fetch(`/api/rapports/trimestriels?annee=${trimestre.annee}`, { cache: "no-store" });
      if (!reponse.ok) {
        setTotaux(null);
        setErreur("Impossible de télécharger le rapport. Reconnectez-vous si nécessaire.");
        return;
      }
      const corps: ReponseRapport = await reponse.json();
      if (corps.annee !== trimestre.annee) throw new Error("Rapport indisponible.");
      const totalConfirme = corps.trimestres.find((option) => option.numero === trimestre.numero);
      if (!totalConfirme) throw new Error("Rapport indisponible.");
      setTotaux(corps.trimestres);
      const fichier = creerPDF(trimestre, totalConfirme.totalHeures);
      const url = URL.createObjectURL(new Blob([fichier], { type: "application/pdf" }));
      const lien = document.createElement("a");
      lien.href = url;
      lien.download = `rapport-heures-${trimestre.id}.pdf`;
      lien.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
      setMessage(`Le rapport ${trimestre.id} a été généré.`);
    } catch {
      setTotaux(null);
      setErreur("Impossible de télécharger le rapport.");
    } finally {
      setExportation(false);
    }
  };

  return (
    <main>
      <header className="entete">
        <Link className="marque" href="/" aria-label="Panier Solidaire — accueil">
          <span aria-hidden="true">P</span>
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
              Consulte le total trimestriel et produis un document sans détail
              nominatif pour les bailleurs de fonds.
            </p>
          </div>
        </section>

        <section className="panneau-rapport" aria-labelledby="rapport-trimestriel">
          <div className="controle-trimestre">
            <label htmlFor="annee">Année</label>
            <select
              id="annee"
              value={annee}
              disabled={exportation}
              onChange={(event) => {
                const nouvelleAnnee = Number(event.target.value);
                if (nouvelleAnnee === annee) return;
                setTotaux(null);
                setErreur("");
                setMessage("");
                setTrimestreId(`${nouvelleAnnee}-T${trimestre.numero}`);
                setAnnee(nouvelleAnnee);
              }}
            >
              {annees.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
            <label htmlFor="trimestre">Période du rapport</label>
            <select
              id="trimestre"
              value={trimestreId}
              disabled={exportation}
              onChange={(event) => {
                setTrimestreId(event.target.value);
                setMessage("");
              }}
            >
              {TRIMESTRES.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.libelle}
                </option>
              ))}
            </select>
          </div>

          <div className="total-heures" aria-busy={chargement}>
            <p>Total confirmé</p>
            <h2 id="rapport-trimestriel">
              {!totaux ? "—" : afficherHeures(total)} <span>heures</span>
            </h2>
            <p>
              Seules les présences confirmées du trimestre sélectionné sont
              comptabilisées.
            </p>
          </div>

          <button
            className="primaire bouton-pdf"
            type="button"
            onClick={telecharger}
            disabled={!totaux || exportation}
          >
            {exportation ? "Téléchargement..." : "Télécharger le rapport PDF"}
          </button>
          {erreur ? (
            <div className="etat-rapport" role="alert">
              <p>{erreur}</p>
              <button
                className="secondaire"
                type="button"
                onClick={() => setRafraichissement((valeur) => valeur + 1)}
              >
                Réessayer
              </button>
            </div>
          ) : null}
          {message ? (
            <p className="message" role="status">
              {message}
            </p>
          ) : null}
        </section>

        <section className="comparaison" aria-labelledby="comparaison-annuelle">
          <div>
            <p className="surtitre">Vue annuelle</p>
            <h2 id="comparaison-annuelle">Comparaison des trimestres</h2>
          </div>
          <div className="barres" aria-busy={chargement}>
            {TRIMESTRES.map((option) => {
              const totalOption =
                totaux?.find((totalTrimestre) => totalTrimestre.numero === option.numero)
                  ?.totalHeures ?? 0;

              return (
                <button
                  className={option.id === trimestreId ? "barre-active" : ""}
                  type="button"
                  key={option.id}
                  disabled={exportation}
                  onClick={() => {
                    setTrimestreId(option.id);
                    setMessage("");
                  }}
                  aria-label={`Afficher ${option.libelle}: ${totaux ? afficherHeures(totalOption) : "indisponible"} heures`}
                >
                  <span>T{option.numero}</span>
                  <span className="rail-barre" aria-hidden="true">
                    <span style={{ width: `${(totalOption / maximum) * 100}%` }} />
                  </span>
                  <strong>{!totaux ? "—" : afficherHeures(totalOption)} h</strong>
                </button>
              );
            })}
          </div>
          <p className="note-confidentialite">
            Le rapport exporté contient seulement la période et le total.
          </p>
        </section>
      </div>
    </main>
  );
}
