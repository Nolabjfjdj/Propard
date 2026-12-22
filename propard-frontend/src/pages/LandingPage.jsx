import { useState } from 'react';
import PropardIcon from '../components/PropardIcon';
import './LandingPage.css';

const features = [
  {
    id: 'conversations-privees',
    title: 'Conversations privées',
    description: 'Échange avec tes contacts dans un espace pensé pour des discussions simples et agréables.',
    alt: 'Aperçu des conversations privées Propard'
  },
  {
    id: 'groupes',
    title: 'Groupes',
    description: 'Retrouve tes discussions de groupe et échange avec plusieurs personnes au même endroit.',
    alt: 'Aperçu des groupes Propard'
  },
  {
    id: 'propard-ai',
    title: 'Propard AI',
    description: 'Discute avec l’assistant intégré à Propard pour poser tes questions et obtenir de l’aide.',
    alt: 'Aperçu de Propard AI'
  },
  {
    id: 'partage-fichiers',
    title: 'Partage de fichiers',
    description: 'Ajoute des fichiers à tes messages et partage-les dans tes conversations.',
    alt: 'Aperçu du partage de fichiers Propard'
  },
  {
    id: 'parametres',
    title: 'Paramètres et personnalisation',
    description: 'Personnalise ton expérience et retrouve les réglages de ton compte.',
    alt: 'Aperçu des paramètres Propard'
  }
];

function Screenshot({ id, alt }) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="landing-screenshot">
      {!failed ? (
        <picture>
          <source media="(max-width: 699px)" srcSet={`/screenshots/${id}-phone.png`} />
          <img
            src={`/screenshots/${id}-computer.png`}
            alt={alt}
            loading="lazy"
            onError={() => setFailed(true)}
          />
        </picture>
      ) : (
        <div className="landing-screenshot-empty">
          <span className="landing-screenshot-mark">P.</span>
          <span>Capture bientôt disponible</span>
          <small>{id}-phone.png / {id}-computer.png</small>
        </div>
      )}
    </div>
  );
}

export default function LandingPage() {
  return (
    <main className="landing-page">
      <header className="landing-header">
        <a className="landing-brand" href="/" aria-label="Propard, accueil">
          <span>Propard</span><b>.</b>
        </a>
        <nav className="landing-nav" aria-label="Navigation principale">
          <a href="#fonctionnalites">Fonctionnalités</a>
          <a href="/help">Aide</a>
          <a className="landing-login" href="/login">Se connecter</a>
          <a className="landing-register" href="/register">Créer un compte</a>
        </nav>
      </header>

      <section className="landing-hero">
        <div className="landing-hero-copy">
          <span className="landing-eyebrow">BIENVENUE SUR PROPARD</span>
          <h1>Tout ton espace de discussion, <em>au même endroit.</em></h1>
          <p>Discute avec tes contacts, retrouve tes groupes et découvre Propard AI dans une seule application.</p>
          <div className="landing-actions">
            <a className="landing-register landing-primary" href="/register">Commencer gratuitement</a>
            <a className="landing-secondary" href="#fonctionnalites">Découvrir Propard</a>
          </div>
        </div>
        <div className="landing-hero-preview">
          <Screenshot id="accueil" alt="Aperçu de l’accueil de Propard" />
        </div>
      </section>

      <section className="landing-features" id="fonctionnalites">
        <div className="landing-section-heading">
          <span className="landing-eyebrow">DÉCOUVRIR</span>
          <h2>Les fonctionnalités de Propard</h2>
          <p>Retrouve ici un aperçu des différents espaces de l’application.</p>
        </div>
        <div className="landing-feature-list">
          {features.map((feature, index) => (
            <article className={`landing-feature ${index % 2 ? 'landing-feature-reverse' : ''}`} key={feature.id}>
              <div className="landing-feature-copy">
                <span className="landing-feature-number">{String(index + 1).padStart(2, '0')}</span>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
              </div>
              <Screenshot id={feature.id} alt={feature.alt} />
            </article>
          ))}
        </div>
      </section>

      <section className="landing-cta">
        <span className="landing-eyebrow">REJOINDRE PROPARD</span>
        <h2>Prêt à découvrir Propard ?</h2>
        <p>Crée ton compte pour accéder à ton espace.</p>
        <a className="landing-register landing-primary" href="/register">Créer mon compte</a>
      </section>

      <footer className="landing-footer">
        <a className="landing-brand" href="/">Propard<b>.</b></a>
        <div>
          <a href="/help">Aide</a>
          <a href="/privacy">Confidentialité</a>
          <a href="/terms">CGU</a>
          <a href="/copyright">Copyright</a>
        </div>
        <span>© 2026 Propard</span>
      </footer>
    </main>
  );
}
