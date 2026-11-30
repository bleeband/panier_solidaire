"""Crée (ou met à jour) les étiquettes du projet dans un ou plusieurs dépôts GitHub.

Prérequis : GitHub CLI installé et authentifié (`gh auth login`).

Exemples :
    python scripts/creer_etiquettes.py --repo mon-org/firme-a
    python scripts/creer_etiquettes.py --repo mon-org/firme-a mon-org/firme-b
"""

import argparse
import shutil
import subprocess
import sys

ETIQUETTES = [
    ("user-story", "0E8A16", "Fonctionnalité du point de vue d'un utilisateur"),
    ("tâche", "C5DEF5", "Travail non technique : entrevue, mandat, contrat, présentation"),
    ("bug", "D73A4A", "Comportement incorrect du produit"),
    ("demande-client", "FBCA04", "Demande reçue du client dans Teams"),
    ("conformité", "5319E7", "Loi 25, contrat, licences, éthique"),
    ("documentation", "0075CA", "Documentation du projet ou de livraison"),
    ("priorité-haute", "B60205", "À traiter en premier"),
    ("priorité-moyenne", "D93F0B", "Important, mais pas urgent"),
    ("priorité-basse", "C2E0C6", "Si le temps le permet"),
    ("hors-portée", "444444", "Hors de la portée du contrat : avenant requis"),
    ("bloqué", "E99695", "En attente d'une réponse ou d'une dépendance"),
]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--repo", nargs="+", required=True, help="Dépôt(s) au format organisation/depot")
    args = parser.parse_args()

    if shutil.which("gh") is None:
        print("Erreur : GitHub CLI (gh) est introuvable. Installez-le : https://cli.github.com", file=sys.stderr)
        return 1

    echecs = 0
    for depot in args.repo:
        print(f"\n== {depot} ==")
        for nom, couleur, description in ETIQUETTES:
            resultat = subprocess.run(
                ["gh", "label", "create", nom, "--color", couleur, "--description", description,
                 "--repo", depot, "--force"],
                capture_output=True, text=True, encoding="utf-8",
            )
            if resultat.returncode == 0:
                print(f"  [ok] {nom}")
            else:
                echecs += 1
                print(f"  [erreur] {nom} : {resultat.stderr.strip()}", file=sys.stderr)

    return 1 if echecs else 0


if __name__ == "__main__":
    sys.exit(main())
