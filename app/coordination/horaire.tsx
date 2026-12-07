"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { deconnecter } from "../connexion/actions";
import { type FormEvent, useEffect, useState } from "react";
import type { Quart as QuartBase } from "./donnees-demo";
import "./coordination.css";
import { heureMontreal } from "@/lib/heure-montreal";

const formatSemaine = new Intl.DateTimeFormat("fr-CA", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const formatJour = new Intl.DateTimeFormat("fr-CA", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

const dateUTC = (date: string) => new Date(`${date}T00:00:00Z`);

function ajouterJours(date: string, jours: number) {
  const jour = dateUTC(date);
  jour.setUTCDate(jour.getUTCDate() + jours);
  return jour.toISOString().slice(0, 10);
}

type Presence = { id: string; benevole_id: string; presence: boolean | null };
type Quart = QuartBase & { presences: Presence[] };
type Brouillon = Omit<Quart, "capacite"> & { capacite: string };

type Benevole = { id: string; nom: string };

export default function Horaire() {
  const router = useRouter();
  const [quarts, setQuarts] = useState<Quart[]>([]);
  const [benevoles, setBenevoles] = useState<Benevole[]>([]);
  const [debutSemaine, setDebutSemaine] = useState("");
  const [chargement, setChargement] = useState(true);
  const [erreurChargement, setErreurChargement] = useState("");
  const [actualisation, setActualisation] = useState(0);
  const [brouillon, setBrouillon] = useState<Brouillon | null>(null);
  const [benevoleId, setBenevoleId] = useState("");
  const [erreur, setErreur] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [enregistrement, setEnregistrement] = useState(false);
  const [erreurPresence, setErreurPresence] = useState("");
  const [maintenant, setMaintenant] = useState("");

  useEffect(() => {
    const actualiserHeure = () => setMaintenant(heureMontreal());
    actualiserHeure();
    const minuterie = window.setInterval(actualiserHeure, 15000);
    return () => window.clearInterval(minuterie);
  }, []);
  const [erreurSuppression, setErreurSuppression] = useState("");

  useEffect(() => {
    const controle = new AbortController();

    async function charger() {
      try {
        const reponse = await fetch("/api/coordination", { cache: "no-store", signal: controle.signal });
        if (reponse.status === 401 || reponse.status === 403) {
          router.replace("/connexion");
          return;
        }
        if (!reponse.ok) throw new Error("Impossible de récupérer les horaires.");

        const donnees: { quarts: Quart[]; benevoles: Benevole[] } = await reponse.json();
        if (controle.signal.aborted) return;

        setQuarts(donnees.quarts);
        setBenevoles(donnees.benevoles);
        const aujourdHui = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Toronto" });
        const jour = dateUTC(aujourdHui).getUTCDay();
        setDebutSemaine((semaine) => semaine || ajouterJours(aujourdHui, -((jour + 6) % 7)));
      } catch {
        if (!controle.signal.aborted) setErreurChargement("Impossible de récupérer les horaires.");
      } finally {
        if (!controle.signal.aborted) setChargement(false);
      }
    }

    void charger();
    return () => controle.abort();
  }, [actualisation, router]);

  function actualiser() {
    setChargement(true);
    setErreurChargement("");
    setErreurSuppression("");
    setConfirmation("");
    setErreurPresence("");
    setActualisation((valeur) => valeur + 1);
  }

  const finSemaine = debutSemaine ? ajouterJours(debutSemaine, 6) : "";
  const quartsVisibles = quarts
    .filter((quart) => quart.date >= debutSemaine && quart.date <= finSemaine)
    .sort((a, b) => a.date.localeCompare(b.date) || a.debut.localeCompare(b.debut));

  const joursSemaine = debutSemaine
  ? Array.from({ length: 7 }, (_, index) => {
      const date = ajouterJours(debutSemaine, index);

      return {
        date,
        nom: formatJour.format(dateUTC(date)),
        quarts: quartsVisibles
          .filter((quart) => quart.date === date)
          .sort((a, b) => a.debut.localeCompare(b.debut)),
      };
    })
  : [];


  const quartsNonCombles = quartsVisibles.filter((quart) => quart.benevoles.length < quart.capacite).length;
  const benevole = benevoles.find((personne) => personne.id === benevoleId);

  function changerSemaine(jours: number) {
    setErreurPresence("");
    setDebutSemaine((date) => ajouterJours(date, jours));
    setConfirmation("");
  }

  function nouveauQuart() {
    setBrouillon({ id: "", date: debutSemaine, debut: "09:00", fin: "12:00", tache: "", capacite: "1", benevoles: [], presences: [] });
    setBenevoleId("");
    setErreur("");
    setConfirmation("");
    setErreurSuppression("");
  }

  async function supprimerQuart(quart: Quart) {
    if (enregistrement || quart.benevoles.length || !window.confirm(`Supprimer le quart « ${quart.tache} » ?`)) return;
    setEnregistrement(true);
    setErreurSuppression("");
    setConfirmation("");
    try {
      const reponse = await fetch("/api/coordination", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: quart.id }),
      });
      if (reponse.status === 401 || reponse.status === 403) {
        router.replace("/connexion");
        return;
      }
      const resultat = await reponse.json();
      if (!reponse.ok) {
        setErreurSuppression(resultat.erreur || "Impossible de supprimer le quart.");
        return;
      }
      actualiser();
      setConfirmation("Quart supprimé.");
    } catch {
      setErreurSuppression("Impossible de supprimer le quart. Vérifie la connexion.");
    } finally {
      setEnregistrement(false);
    }
  }

  function modifierQuart(quart: Quart) {
    setBrouillon({ ...quart, capacite: String(quart.capacite) });
    setBenevoleId("");
    setErreur("");
    setConfirmation("");
  }

  function fermerEditeur() {
    setBrouillon(null);
    setBenevoleId("");
    setErreur("");
  }

  function ajouterBenevole(brouillon: Brouillon) {
    if (!benevole || brouillon.benevoles.includes(benevole.id)) return;

    if (brouillon.benevoles.length >= Number(brouillon.capacite)) {
      setErreur("Ce quart est complet. Libère une place ou ajuste la capacité.");
      return;
    }

    setBrouillon({ ...brouillon, benevoles: [...brouillon.benevoles, benevole.id] });
    setBenevoleId("");
    setErreur("");
  }

  async function enregistrerPresence(inscription: Presence, presence: boolean | null) {
    if (enregistrement || inscription.presence === presence) return;
    setEnregistrement(true);
    setErreurPresence("");
    setConfirmation("");

    try {
      const reponse = await fetch("/api/coordination/presences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: inscription.id, anciennePresence: inscription.presence, presence }),
      });
      if (reponse.status === 401 || reponse.status === 403) {
        router.replace("/connexion");
        return;
      }
      const resultat = await reponse.json();
      if (!reponse.ok) {
        setErreurPresence(resultat.erreur || "Impossible d'enregistrer la présence.");
        return;
      }

      setQuarts((liste) => liste.map((quart) => ({
        ...quart,
        presences: quart.presences.map((item) =>
          item.id === inscription.id ? { ...item, presence: resultat.presence } : item),
      })));
      setConfirmation("Présence enregistrée.");
    } catch {
      setErreurPresence("Impossible d'enregistrer la présence. Vérifie la connexion.");
    } finally {
      setEnregistrement(false);
    }
  }

  async function enregistrer(event: FormEvent<HTMLFormElement>, brouillon: Brouillon) {
    event.preventDefault();
    const capacite = Number(brouillon.capacite);
    const tache = brouillon.tache.trim();

    if (!tache || !brouillon.date || !brouillon.debut || !brouillon.fin || brouillon.debut >= brouillon.fin) {
      setErreur("Indique une tâche, une date et une heure de fin après le début.");
      return;
    }

    if (!Number.isInteger(capacite) || capacite < 1 || capacite < brouillon.benevoles.length) {
      setErreur("La capacité doit être d’au moins une place et couvrir les inscriptions.");
      return;
    }

    const original = quarts.find((quart) => quart.id === brouillon.id);
    const creation = brouillon.id === "";
    if ((!original && !creation) || enregistrement) return;

    setEnregistrement(true);
    setErreur("");

    try {
      const reponse = await fetch("/api/coordination", {
        method: creation ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ original, quart: { ...brouillon, capacite, tache } }),
      });
      if (reponse.status === 401 || reponse.status === 403) {
        router.replace("/connexion");
        return;
      }
      const resultat = await reponse.json();
      if (!reponse.ok) {
        setErreur(resultat.erreur || "Impossible d'enregistrer le quart.");
        return;
      }

      if (brouillon.date < debutSemaine || brouillon.date > finSemaine) {
        const jour = dateUTC(brouillon.date).getUTCDay();
        setDebutSemaine(ajouterJours(brouillon.date, -((jour + 6) % 7)));
      }

      fermerEditeur();
      actualiser();
      setConfirmation(creation ? `Quart « ${tache} » créé.` : `Quart « ${tache} » enregistré.`);
    } catch {
      setErreur("Impossible d'enregistrer le quart. Vérifie la connexion.");
    } finally {
      setEnregistrement(false);
    }
  }

  return (
    <main className="coordination">
      <header className={`entete coordination-hors-impression`}>
        <Link className="marque" href="/">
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
        <form action={deconnecter}>
          <button className="secondaire" type="submit">Déconnexion</button>
        </form>
      </header>

      <div className={`contenu coordination-contenu`}>
        <h1>Horaire des bénévoles</h1>

        {chargement ? <p role="status">Chargement des horaires...</p> : null}
        {erreurChargement ? (
          <div role="alert">
            <p>{erreurChargement}</p>
            <button className="secondaire coordination-hors-impression" type="button" onClick={actualiser}>Réessayer</button>
          </div>
        ) : null}
        {!chargement && !erreurChargement && debutSemaine ? (
        <section aria-labelledby="semaine">
          <div className="coordination-entete-semaine">
            <h2 id="semaine">
              Semaine du {formatSemaine.formatRange(dateUTC(debutSemaine), dateUTC(finSemaine))}
            </h2>
            <div className={`coordination-actions coordination-hors-impression`}>
              <button className="primaire" type="button" onClick={nouveauQuart} disabled={!!brouillon || enregistrement}>Ajouter un quart</button>
              <button className="secondaire" type="button" onClick={actualiser} disabled={!!brouillon || enregistrement}>Actualiser</button>
              <button className="secondaire" type="button" onClick={() => changerSemaine(-7)} disabled={!!brouillon || enregistrement}>
                Semaine précédente
              </button>
              <button className="secondaire" type="button" onClick={() => changerSemaine(7)} disabled={!!brouillon || enregistrement}>
                Semaine suivante
              </button>
              <button className="primaire" type="button" onClick={() => window.print()} disabled={!!brouillon || enregistrement}>
                Imprimer l’horaire
              </button>
            </div>
          </div>
          <p aria-live="polite">
            {quartsNonCombles} quart{quartsNonCombles === 1 ? "" : "s"} à combler sur {quartsVisibles.length}
          </p>
          <p className={`message coordination-hors-impression`} role="status">{confirmation}</p>
          {erreurPresence ? <p className="message coordination-hors-impression" role="alert">{erreurPresence}</p> : null}
          {erreurSuppression ? <p className="message coordination-hors-impression" role="alert">{erreurSuppression}</p> : null}
          {brouillon?.id === "" ? (
            <form className="coordination-carte coordination-editeur coordination-hors-impression" onSubmit={(event) => enregistrer(event, brouillon)}>
              <fieldset disabled={enregistrement} style={{ display: "grid", gap: "1rem", border: 0, padding: 0, minWidth: 0 }}>
                <h3>Nouveau quart</h3>
                <label>Tâche du quart
                  <input required maxLength={100} value={brouillon.tache} onChange={(event) => setBrouillon({ ...brouillon, tache: event.target.value })} />
                </label>
                <div className="deux-colonnes">
                  <label>Date
                    <input required type="date" value={brouillon.date} onChange={(event) => setBrouillon({ ...brouillon, date: event.target.value })} />
                  </label>
                  <label>Nombre de places
                    <input required type="number" min={1} step={1} value={brouillon.capacite} onChange={(event) => setBrouillon({ ...brouillon, capacite: event.target.value })} />
                  </label>
                  <label>Début
                    <input required type="time" value={brouillon.debut} onChange={(event) => setBrouillon({ ...brouillon, debut: event.target.value })} />
                  </label>
                  <label>Fin
                    <input required type="time" value={brouillon.fin} onChange={(event) => setBrouillon({ ...brouillon, fin: event.target.value })} />
                  </label>
                </div>
                {erreur ? <p className="message" role="alert">{erreur}</p> : null}
                <div className="coordination-actions">
                  <button className="primaire" type="submit">Créer le quart</button>
                  <button className="secondaire" type="button" onClick={fermerEditeur}>Annuler</button>
                </div>
              </fieldset>
            </form>
          ) : null}


          <div className="coordination-calendrier">
            {joursSemaine.map((jour) => (
                <section className="coordination-colonne-jour" key={jour.date}>
                  <header className="coordination-entete-jour">
                    <h3>{jour.nom}</h3>
                    <span>{jour.quarts.length} quart(s)</span>
                  </header>

                  <div className="coordination-quarts-jour">
                    {jour.quarts.length === 0 ? <p>Aucun quart</p> : null}
                    {jour.quarts.map((quart) => {
              const places = Math.max(0, quart.capacite - quart.benevoles.length);
              const edition = brouillon?.id === quart.id ? brouillon : null;
              const quartTermine = !!maintenant && quart.date + "T" + quart.fin <= maintenant;
              const inscrits = benevoles.filter((personne) => quart.benevoles.includes(personne.id));

              return (
                <article className="coordination-carte" key={quart.id} aria-labelledby={`quart-${quart.id}`}>
                  <div className="coordination-resume">
                    <div>
                      <h3 id={`quart-${quart.id}`}>{quart.tache}</h3>
                      <p>{quart.debut} à {quart.fin}</p>
                    </div>
                    <span className={places > 0 ? `places coordination-a-combler` : "places"}>
                      {places === 0 ? "Complet" : `${places} place${places === 1 ? "" : "s"} à combler`}
                    </span>
                  </div>

                    <div className="coordination-inscrits">
                      <strong className="coordination-hors-impression">Bénévoles inscrits</strong>
                      {!inscrits.length ? (
                        <>
                          <span className="coordination-hors-impression">Aucun pour le moment</span>
                          <span className="coordination-impression-seulement">Aucun bénévole inscrit</span>
                        </>
                      ) : inscrits.map((personne) => {
                        const inscription = quart.presences.find((item) => item.benevole_id === personne.id);
                        return (
                          <label className="coordination-inscription" key={personne.id}>
                            <span>{personne.nom}</span>
                            {inscription ? (
                              <select
                                className="coordination-hors-impression"
                                aria-label={`Présence de ${personne.nom}`}
                                disabled={!!brouillon || enregistrement}
                                value={inscription.presence === null ? "" : String(inscription.presence)}
                                onChange={(event) => enregistrerPresence(inscription,
                                  event.target.value === "" ? null : event.target.value === "true")}
                              >
                                <option value="">Non confirmé</option>
                                <option value="true" disabled={!quartTermine}>Présent</option>
                                <option value="false" disabled={!quartTermine}>Absent</option>
                              </select>
                            ) : null}
                          </label>
                        );
                             })}
                           </div>

                  <div className="coordination-hors-impression">
                    {!edition ? (
                      <button className="secondaire" type="button" onClick={() => modifierQuart(quart)} disabled={!!brouillon || enregistrement}>
                        Modifier
                      </button>
                    ) : null}
                    {!edition && !quart.benevoles.length ? (
                      <button className="secondaire" type="button" onClick={() => supprimerQuart(quart)} disabled={!!brouillon || enregistrement}>
                        Supprimer
                      </button>
                      ) : null}
                  </div>

                  {edition ? (
                    <form className={`coordination-editeur coordination-hors-impression`} onSubmit={(event) => enregistrer(event, edition)}>
                      <fieldset disabled={enregistrement} style={{ display: "grid", gap: "1rem", border: 0, padding: 0, minWidth: 0 }}>
                      <label>
                        Tâche du quart
                        <input required maxLength={100} value={edition.tache} onChange={(event) => setBrouillon({ ...edition, tache: event.target.value })} />
                      </label>
                      <div className="deux-colonnes">
                        <label>
                          Date
                          <input required type="date" value={edition.date} onChange={(event) => setBrouillon({ ...edition, date: event.target.value })} />
                        </label>
                        <label>
                          Nombre de places
                          <input required type="number" min={1} step={1} value={edition.capacite} onChange={(event) => setBrouillon({ ...edition, capacite: event.target.value })} />
                        </label>
                        <label>
                          Début
                          <input required type="time" value={edition.debut} onChange={(event) => setBrouillon({ ...edition, debut: event.target.value })} />
                        </label>
                        <label>
                          Fin
                          <input required type="time" value={edition.fin} onChange={(event) => setBrouillon({ ...edition, fin: event.target.value })} />
                        </label>
                      </div>

                      <fieldset className="coordination-benevoles">
                        <legend>Inscriptions du quart</legend>
                        {edition.benevoles.map((id) => {
                          const personne = benevoles.find((item) => item.id === id);
                          return (
                            <div className="coordination-inscription" key={id}>
                              <span>{personne?.nom}</span>
                              <button
                                className="secondaire"
                                type="button"
                                aria-label={`Retirer ${personne?.nom}`}
                                onClick={() => {
                                  setBrouillon({ ...edition, benevoles: edition.benevoles.filter((item) => item !== id) });
                                  setErreur("");
                                }}
                              >
                                Retirer
                              </button>
                            </div>
                          );
                        })}
                        <label>
                          Bénévole à ajouter
                          <select value={benevoleId} onChange={(event) => {
                            setBenevoleId(event.target.value);
                            setErreur("");
                          }}>
                            <option value="">Choisir un bénévole</option>
                            {benevoles.filter((personne) => !edition.benevoles.includes(personne.id)).map((personne) => (
                              <option key={personne.id} value={personne.id}>{personne.nom}</option>
                            ))}
                          </select>
                        </label>
                        <button className="secondaire" type="button" onClick={() => ajouterBenevole(edition)} disabled={!benevole}>
                          Ajouter au quart
                        </button>
                      </fieldset>

                      {erreur ? <p className="message" role="alert">{erreur}</p> : null}
                      <div className="coordination-actions">
                        <button className="primaire" type="submit">{enregistrement ? "Enregistrement..." : "Enregistrer"}</button>
                        <button className="secondaire" type="button" onClick={fermerEditeur}>Annuler</button>
                      </div>
                      </fieldset>
                    </form>
                  ) : null}
                </article>
              );
            })}
          </div>
        </section>
      ))}
    </div>
    </section>
        ) : null}
      </div>
    </main>
  );
}
