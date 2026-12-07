import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { connecter } from "./actions";

async function ErreurConnexion({ searchParams }: { searchParams: Promise<{ erreur?: string }> }) {
  const { erreur } = await searchParams;
  return erreur ? <p className="message" role="alert">Identifiant ou mot de passe incorrect.</p> : null;
}

export default function ConnexionPage({ searchParams }: PageProps<"/connexion">) {
  return (
    <main>
      <header className="entete">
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
      </header>
      <div className="contenu" style={{ maxWidth: 440 }}>
        <section className="formulaire">
          <p className="surtitre">Espace administratif</p>
          <h1>Connexion</h1>
          <p>Connectez-vous à votre espace administratif.</p>
          <form action={connecter}>
            <label>
              Identifiant
              <input name="identifiant" autoComplete="username" required />
            </label>
            <label>
              Mot de passe
              <input name="motDePasse" type="password" autoComplete="current-password" required />
            </label>
            <Suspense fallback={null}>
              <ErreurConnexion searchParams={searchParams} />
            </Suspense>
            <button className="primaire" type="submit">Se connecter</button>
            <Link href="/">Retour à l’espace bénévole</Link>
          </form>
        </section>
      </div>
    </main>
  );
}
