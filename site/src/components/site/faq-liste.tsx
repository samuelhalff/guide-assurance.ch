import type { ReactNode } from "react";

/* Accordéon unique de toutes les FAQ (outils, guides, actualités, accueil) : rangées pleine largeur sur un filet fin,
   question au poids moyen, chevron qui pivote à l'ouverture, rangée de 48 px au moins, focus visible (règle globale).
   <details>/<summary> natifs : fonctionne sans JavaScript et la réponse reste dans le HTML statique, mot pour mot celle
   du JSON-LD FAQPage. Ni carte, ni ombre, ni icône par question. Styles : app/styles/site.css (.faq-liste). */
export type EntreeFaq = { q: string; a: string | string[]; src?: ReactNode };

export function FaqListe({ faq, niveau = 3 }: { faq: EntreeFaq[]; niveau?: 2 | 3 }) {
  if (!faq.length) return null;
  const Titre = niveau === 2 ? "h2" : "h3";
  return (
    <div className="faq-liste" data-faq>
      {faq.map((f) => (
        <details className="faq-item" key={f.q}>
          <summary className="faq-question">
            <Titre>{f.q}</Titre>
            <svg aria-hidden="true" viewBox="0 0 16 16" className="faq-chevron" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
              <path d="M3.5 6 8 10.5 12.5 6" />
            </svg>
          </summary>
          <div className="faq-reponse">
            {(Array.isArray(f.a) ? f.a : [f.a]).map((p) => (
              <p key={p}>{p}</p>
            ))}
            {f.src ? <p className="src">{f.src}</p> : null}
          </div>
        </details>
      ))}
    </div>
  );
}
