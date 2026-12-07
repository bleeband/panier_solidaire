"use client";

import Image from "next/image";
import Link from "next/link";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { normaliserTelephoneE164 } from "@/lib/rappels-sms";

type Quart = {
  id: string;
  date: string;
  heureDebut: string;
  heureFin: string;
  tache: string;
  placesRestantes: number;
};

type Coordonnees = {
  prenom: string;
  nom: string;
  telephone: string;
  courriel: string;
};

type GestionInscription = { inscriptionId: string; gestionToken: string };
type EtatReprise = "inactive" | "chargement" | "prete" | "erreur";

const CLE_BROUILLON = "panier-solidaire.inscription-benevole.v1";
const COORDONNEES_VIDES: Coordonnees = {
  prenom: "",
  nom: "",
  telephone: "",
  courriel: "",
};

const formatDate = (date: string) =>
  new Intl.DateTimeFormat("fr-CA", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "America/Toronto",
  }).format(new Date(`${date}T12:00:00Z`));

const texte = (valeur: unknown) => typeof valeur === "string" ? valeur.trim() : "";

const preuveValide = (valeur: unknown): valeur is GestionInscription => {
  const preuve = valeur as Partial<GestionInscription> | null;
  return typeof preuve?.inscriptionId === "string" && typeof preuve.gestionToken === "string";
};

const lirePreuves = (sauvegarde: unknown) => {
  if (preuveValide(sauvegarde)) return [sauvegarde];
  const liste = (sauvegarde as { inscriptions?: unknown[] } | null)?.inscriptions;
  return Array.isArray(liste) ? liste.filter(preuveValide) : [];
};

/** Regroupe les quarts par date ISO (YYYY-MM-DD). */
function grouperParJour(quarts: Quart[]) {
  const groupes: { date: string; libelle: string; quarts: Quart[] }[] = [];
  const index = new Map<string, number>();

  for (const quart of quarts) {
    let pos = index.get(quart.date);
    if (pos === undefined) {
      pos = groupes.length;
      index.set(quart.date, pos);
      groupes.push({ date: quart.date, libelle: formatDate(quart.date), quarts: [] });
    }
    groupes[pos].quarts.push(quart);
  }
  return groupes;
}

export default function Home() {
  const [coordonnees, setCoordonnees] = useState(COORDONNEES_VIDES);
  const [ancienBrouillon, setAncienBrouillon] = useState(false);
  const [quarts, setQuarts] = useState<Quart[] | null>(null);
  const [erreurQuarts, setErreurQuarts] = useState(false);
  const [actualisation, setActualisation] = useState(0);
  const [quartId, setQuartId] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [message, setMessage] = useState("");
  const [jourActif, setJourActif] = useState("");
  const [confirmation, setConfirmation] = useState<{
    prenom: string;
    quart: Quart;
    smsDemande: boolean;
    smsConfirmation: boolean;
  } | null>(null);
  const [gestion, setGestion] = useState<GestionInscription | null>(null);
  const [consentementSms, setConsentementSms] = useState(false);
  const [preuves, setPreuves] = useState<GestionInscription[]>([]);
  const [preuveActive, setPreuveActive] = useState<GestionInscription | null>(null);
  const [etatReprise, setEtatReprise] = useState<EtatReprise>("inactive");
  const [quartEnregistreId, setQuartEnregistreId] = useState("");

  const conserverPreuves = useCallback((liste: GestionInscription[]) => {
    if (liste.length === 0) {
      window.localStorage.removeItem(CLE_BROUILLON);
    } else {
      window.localStorage.setItem(CLE_BROUILLON, JSON.stringify({ inscriptions: liste }));
    }
    setPreuves(liste);
  }, []);

  const reprendreInscription = useCallback(async (preuve: GestionInscription) => {
    setPreuveActive(preuve);
    setEtatReprise("chargement");
    setMessage("");

    try {
      const reponse = await fetch(`/api/inscriptions/${preuve.inscriptionId}`, {
        headers: { Authorization: `Bearer ${preuve.gestionToken}` },
        cache: "no-store",
      });
      if (!reponse.ok) throw new Error();

      const inscription = await reponse.json();
      setCoordonnees({
        prenom: texte(inscription.prenom), nom: texte(inscription.nom),
        telephone: texte(inscription.telephone), courriel: texte(inscription.courriel),
      });
      setConsentementSms(inscription.consentementSms === true);
      const quartExistant = texte(inscription.quartId);
      setQuartId(quartExistant);
      setQuartEnregistreId(quartExistant);
      setGestion(preuve);
      setConfirmation(null);
      setEtatReprise("prete");
    } catch {
      setGestion(null);
      setQuartEnregistreId("");
      setEtatReprise("erreur");
      setMessage("Impossible de reprendre cette inscription. Réessaie ou oublie sa preuve locale.");
    }
  }, []);

  useEffect(() => {
    const hydratation = window.setTimeout(async () => {
      try {
        const brut = window.localStorage.getItem(CLE_BROUILLON);
        if (!brut) return;

        const sauvegarde = JSON.parse(brut);
        const preuvesSauvegardees = lirePreuves(sauvegarde);
        if (preuvesSauvegardees.length > 0) {
          setPreuves(preuvesSauvegardees);
          await reprendreInscription(preuvesSauvegardees.at(-1)!);
          return;
        }

        const profil = sauvegarde?.profil;
        const [prenom, ...nom] = texte(profil?.nomComplet).split(/\s+/);
        if (!prenom) return;

        setCoordonnees({
          prenom,
          nom: nom.join(" "),
          telephone: texte(profil.telephone),
          courriel: texte(profil.courriel),
        });
        setAncienBrouillon(true);
      } catch {
        // Un ancien brouillon illisible n'empêche pas une nouvelle inscription.
      }
    }, 0);

    return () => window.clearTimeout(hydratation);
  }, [reprendreInscription]);

  useEffect(() => {
    const controle = new AbortController();

    async function chargerQuarts() {
      try {
        const reponse = await fetch("/api/quarts", {
          cache: "no-store",
          signal: controle.signal,
        });
        if (!reponse.ok) throw new Error();

        const liste: Quart[] = await reponse.json();
        if (!Array.isArray(liste)) throw new Error();
        if (!controle.signal.aborted) setQuarts(liste);
      } catch {
        if (!controle.signal.aborted) setErreurQuarts(true);
      }
    }

    void chargerQuarts();
    return () => controle.abort();
  }, [actualisation]);

  const rechargerQuarts = () => {
    setQuartId(quartEnregistreId);
    setQuarts(null);
    setErreurQuarts(false);
    setActualisation((valeur) => valeur + 1);
  };

  const modifier = (champ: keyof Coordonnees, valeur: string) => {
    setCoordonnees((actuelles) => ({ ...actuelles, [champ]: valeur }));
  };

  const effacerBrouillon = () => {
    try {
      const preuve = gestion ?? preuveActive;
      const restantes = preuve
        ? preuves.filter((option) => option.inscriptionId !== preuve.inscriptionId)
        : preuves;
      conserverPreuves(restantes);
      setAncienBrouillon(false);
      setGestion(null);
      setPreuveActive(null);
      setEtatReprise("inactive");
      setQuartEnregistreId("");
      setQuartId("");
      setCoordonnees(COORDONNEES_VIDES);
      setConsentementSms(false);
      setMessage("");
    } catch {
      setMessage("Impossible d’effacer le brouillon dans ce navigateur.");
    }
  };

  const nouvelleInscription = () => {
    setGestion(null);
    setPreuveActive(null);
    setEtatReprise("inactive");
    setQuartEnregistreId("");
    setQuartId("");
    setCoordonnees(COORDONNEES_VIDES);
    setConsentementSms(false);
    setConfirmation(null);
    setMessage("");
  };

  const sauvegarder = async (evenement: FormEvent<HTMLFormElement>) => {
    evenement.preventDefault();
    if (envoi || confirmation || etatReprise === "chargement" || etatReprise === "erreur") return;
    setMessage("");

    const champs = {
      prenom: coordonnees.prenom.trim(),
      nom: coordonnees.nom.trim(),
      telephone: coordonnees.telephone.trim(),
      courriel: coordonnees.courriel.trim(),
    };

    if (!champs.prenom || !champs.nom) {
      setMessage("Remplis ton prénom et ton nom.");
      return;
    }

    if (!champs.telephone && !champs.courriel) {
      setMessage("Ajoute un numéro de téléphone ou une adresse courriel.");
      return;
    }

    if (consentementSms && !normaliserTelephoneE164(champs.telephone)) {
      setMessage("Ajoute un numéro de téléphone valide pour recevoir le rappel SMS.");
      return;
    }

    const quart = quarts?.find((option) => option.id === quartId);
    if (!quart || (!gestion && quart.placesRestantes <= 0)) {
      setMessage("Choisis un quart qui a encore une place disponible.");
      return;
    }

    setEnvoi(true);

    try {
      const reponse = await fetch(gestion ? `/api/inscriptions/${gestion.inscriptionId}` : "/api/inscriptions", {
        method: gestion ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
          ...(gestion ? { Authorization: `Bearer ${gestion.gestionToken}` } : {}),
        },
        body: JSON.stringify({ ...champs, quartId: quart.id, consentementSms }),
      });
      const resultat = await reponse.json().catch(() => null);

      if ([200, 201].includes(reponse.status) && typeof resultat?.inscriptionId === "string") {
        try {
          const preuve = gestion ?? {
            inscriptionId: resultat.inscriptionId,
            gestionToken: resultat.gestionToken,
          };
          if (typeof preuve.gestionToken === "string") {
            const prochaines = [
              ...preuves.filter((option) => option.inscriptionId !== preuve.inscriptionId),
              preuve,
            ];
            conserverPreuves(prochaines);
            setPreuveActive(preuve);
            setGestion(preuve);
            setQuartEnregistreId(quart.id);
            setEtatReprise("prete");
          }
        } catch {
          // L'inscription est confirmée même si le stockage local est indisponible.
        }
        setAncienBrouillon(false);
        setConfirmation({
          prenom: champs.prenom,
          quart,
          smsDemande: consentementSms,
          smsConfirmation: resultat.smsConfirmation === true,
        });
        setCoordonnees(COORDONNEES_VIDES);
        setConsentementSms(false);
        rechargerQuarts();
        return;
      }

      if (reponse.status === 409 && resultat?.code === "QUART_PASSE") {
        setMessage("Ce quart est passé. Choisis un autre quart.");
        rechargerQuarts();
        return;
      }

      if (reponse.status === 409) {
        setMessage("Ce quart est complet. Choisis un autre quart.");
        rechargerQuarts();
        return;
      }

      if (reponse.status === 404 && typeof resultat?.erreur === "string") {
        setMessage("Ce quart n’est plus disponible.");
        rechargerQuarts();
        return;
      }

      setMessage("Impossible de confirmer ton inscription pour le moment.");
    } catch {
      setMessage("La connexion a été interrompue. Vérifie ton inscription auprès de l’équipe avant de réessayer.");
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <main>
      <header className="entete">
        <a className="marque" href="#contenu" aria-label="Panier Solidaire — accueil">
          <Image
            className="marque-logo"
            src="/panier-solidaire-logo.png"
            alt=""
            width={40}
            height={40}
            priority
          />
          Panier Solidaire
        </a>
        <nav className="nav-principale" aria-label="Navigation principale">
          <strong>Espace bénévole</strong>
          <Link href="/connexion">Espace administratif</Link>
        </nav>
      </header>

      <div id="contenu" className="contenu">
        <section className="intro">
          <p className="surtitre">Le Panier solidaire</p>
          <h1>Choisis ton prochain quart de bénévolat.</h1>
          <p>
            Consulte les quarts et réserve la plage qui te convient.
          </p>
        </section>

        {confirmation ? (
          <section className="horaire" aria-labelledby="mon-horaire">
            <h2 id="mon-horaire">Merci, {confirmation.prenom}!</h2>
            <article className="confirmation" role="status">
              <div className="date-badge">
                <strong>{Number(confirmation.quart.date.slice(8, 10))}</strong>
                <span>
                  {new Intl.DateTimeFormat("fr-CA", {
                    month: "short",
                    timeZone: "America/Toronto",
                  }).format(new Date(`${confirmation.quart.date}T12:00:00Z`))}
                </span>
              </div>
              <div>
                <h3>{confirmation.quart.tache}</h3>
                <p>
                  {formatDate(confirmation.quart.date)} · {confirmation.quart.heureDebut} à{" "}
                  {confirmation.quart.heureFin}
                </p>
              </div>
              <span className="statut">Confirmé</span>
            </article>
            <p className="note-confidentialite">
              {confirmation.smsDemande
                ? confirmation.smsConfirmation
                  ? "Un SMS de confirmation avec le lien calendrier a été envoyé."
                  : "Ton inscription est confirmée, mais le SMS n’a pas pu être envoyé."
                : "Ton inscription a été enregistrée. Communique avec l’équipe pour la modifier."}
            </p>
            <a className="lien-calendrier" href={`/c/${confirmation.quart.id}`}>
              Ajouter à mon calendrier
            </a>
          </section>
        ) : null}

        <div className="grille">
          <section className="quarts" aria-labelledby="quarts-disponibles">
            <p className="surtitre">Horaire</p>
            <h2 id="quarts-disponibles">Quarts disponibles</h2>
            {quarts === null && !erreurQuarts ? <p role="status">Chargement des quarts…</p> : null}
            {erreurQuarts ? (
              <>
                <p role="alert">Impossible de charger les quarts.</p>
                <button className="secondaire" type="button" onClick={rechargerQuarts}>
                  Réessayer
                </button>
              </>
            ) : null}
            {quarts?.length === 0 ? <p>Aucun quart à afficher pour le moment.</p> : null}
            {quarts && quarts.length > 0 ? (() => {
              const jours = grouperParJour(quarts);
              const jourSelectionne = jourActif && jours.some((j) => j.date === jourActif) ? jourActif : jours[0].date;

              return (
                <>
                  <nav className="onglets-jours" aria-label="Choisir une journée">
                    {jours.map((jour) => (
                      <button
                        key={jour.date}
                        type="button"
                        className={`onglet-jour ${jourSelectionne === jour.date ? "onglet-actif" : ""}`}
                        onClick={() => setJourActif(jour.date)}
                      >
                        <span className="onglet-numero">
                          {Number(jour.date.slice(8, 10))}
                        </span>
                        <span className="onglet-nom-jour">
                          {new Intl.DateTimeFormat("fr-CA", { weekday: "short", timeZone: "America/Toronto" }).format(new Date(`${jour.date}T12:00:00Z`)).replace(".", "")}
                        </span>
                      </button>
                    ))}
                  </nav>
                  <p className="jour-courant">{jours.find((j) => j.date === jourSelectionne)?.libelle}</p>
                  <div className="liste-quarts">
                    {jours
                      .find((j) => j.date === jourSelectionne)
                      ?.quarts.map((quart) => {
                        const places = quart.placesRestantes;
                        return (
                          <label
                            className={`quart ${quartId === quart.id ? "quart-selectionne" : ""}`}
                            key={quart.id}
                          >
                            <input
                              type="radio"
                              name="quart"
                              value={quart.id}
                              checked={quartId === quart.id}
                              disabled={
                                (places <= 0 && quart.id !== quartEnregistreId) ||
                                envoi ||
                                Boolean(confirmation)
                              }
                              onChange={() => setQuartId(quart.id)}
                            />
                            <strong>{quart.tache}</strong>
                            <span>
                              {quart.heureDebut} à {quart.heureFin}
                            </span>
                            <span className="places">
                              {places <= 0 ? "Complet" : `${places} place${places > 1 ? "s" : ""}`}
                            </span>
                          </label>
                        );
                      })}
                  </div>
                </>
              );
            })() : null}
          </section>

          {!confirmation ? (
            <section className="formulaire" aria-labelledby="formulaire-inscription">
              <p className="surtitre">Tes coordonnées</p>
              <h2 id="formulaire-inscription">{gestion ? "Modifier mon inscription" : "M’inscrire à un quart"}</h2>
              {preuves.length > 0 ? (
                <div className="avis">
                  <strong>Mes inscriptions dans ce navigateur</strong>
                  <p>Choisis une inscription à modifier ou crée une nouvelle inscription.</p>
                  {preuves.map((preuve, index) => (
                    <button
                      className="secondaire"
                      type="button"
                      key={preuve.inscriptionId}
                      onClick={() => void reprendreInscription(preuve)}
                      disabled={envoi || etatReprise === "chargement"}
                    >
                      Inscription {index + 1}
                    </button>
                  ))}
                  <button
                    className="secondaire"
                    type="button"
                    onClick={nouvelleInscription}
                    disabled={envoi || etatReprise === "chargement"}
                  >
                    Ajouter un autre quart
                  </button>
                </div>
              ) : null}
              {ancienBrouillon ? (
                <p>Les coordonnées de ton ancien brouillon ont été préremplies. Vérifie-les avant de t’inscrire.</p>
              ) : null}
              <form onSubmit={sauvegarder} aria-busy={envoi}>
                <fieldset
                  className="champs-inscription"
                  disabled={envoi || etatReprise === "chargement" || etatReprise === "erreur"}
                >
                  <div className="deux-colonnes">
                    <label>
                      Prénom
                      <input
                        required
                        maxLength={100}
                        autoComplete="given-name"
                        value={coordonnees.prenom}
                        onChange={(event) => modifier("prenom", event.target.value)}
                      />
                    </label>
                    <label>
                      Nom
                      <input
                        required
                        maxLength={100}
                        autoComplete="family-name"
                        value={coordonnees.nom}
                        onChange={(event) => modifier("nom", event.target.value)}
                      />
                    </label>
                  </div>

                  <div className="deux-colonnes">
                    <label>
                      Téléphone
                      <input
                        type="tel"
                        maxLength={20}
                        autoComplete="tel"
                        value={coordonnees.telephone}
                        onChange={(event) => modifier("telephone", event.target.value)}
                        placeholder="514 555-0123"
                      />
                    </label>
                    <label>
                      Courriel
                      <input
                        type="email"
                        maxLength={255}
                        autoComplete="email"
                        value={coordonnees.courriel}
                        onChange={(event) => modifier("courriel", event.target.value)}
                        placeholder="nom@exemple.ca"
                      />
                    </label>
                  </div>
                  <p className="aide">Un téléphone ou un courriel est requis.</p>

                  <label className="consentement-sms">
                    <input
                      type="checkbox"
                      checked={consentementSms}
                      onChange={(event) => setConsentementSms(event.target.checked)}
                    />
                    <span>
                      J’accepte de recevoir par SMS la confirmation avec le lien calendrier et un
                      rappel opérationnel la veille de mon quart. Je peux retirer ce consentement ici
                      ou répondre STOP en tout temps.
                    </span>
                  </label>
                </fieldset>

                <div className="avis">
                  <strong>Protection de tes renseignements</strong>
                  <p>
                    Tes renseignements sont enregistrés pour permettre à l’équipe
                    de gérer ton inscription au quart.
                  </p>
                </div>

                {message ? <p className="message" role="alert">{message}</p> : null}

                <button
                  className="primaire"
                  type="submit"
                  disabled={!quartId || envoi || etatReprise === "chargement" || etatReprise === "erreur"}
                >
                  {envoi ? "Enregistrement…" : gestion ? "Enregistrer mes changements" : "Confirmer mon inscription"}
                </button>
                {etatReprise === "erreur" && preuveActive ? (
                  <button
                    className="secondaire"
                    type="button"
                    onClick={() => void reprendreInscription(preuveActive)}
                    disabled={envoi}
                  >
                    Réessayer la reprise
                  </button>
                ) : null}
                {ancienBrouillon || gestion || etatReprise === "erreur" ? (
                  <button className="secondaire" type="button" onClick={effacerBrouillon} disabled={envoi}>
                    Oublier cette inscription sur ce navigateur
                  </button>
                ) : null}
              </form>
            </section>
          ) : null}
        </div>
      </div>
    </main>
  );
}
