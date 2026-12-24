"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRappelVu } from "@/components/demande/lien-rappel";
import type { Porte } from "@shared/demande/portes-cles";
import { RAPPEL, TEXTE_CTA, TEXTE_RAPPEL, ecrirePreremplissage, lienDemande, lirePreremplissage, rappelSousCondition } from "@/lib/demande";
import { suivre } from "@/lib/analytics";
import { Button, buttonVariants } from "@/components/ui/button";

const CLE_MASQUEE = "ga-barre-demande-masquee";

/* Règle commune des actions flottantes du bas d'écran (BarreDemande, BarreOffres) :
   - fermeture par le lecteur, retenue pour la session et pour toutes les barres (même clé) ;
   - cachée tant qu'un champ d'outil (saisie, liste, groupe de choix) est à l'écran : la barre ne couvre jamais un
     calculateur en cours d'usage ; cachée aussi dès qu'un champ a le focus (CSS, demande.css), clavier mobile compris ;
   - place réservée en bas de page et marge de défilement (site.css, demande.css) : un élément qui prend le focus
     s'arrête au-dessus de la barre. */
const CHAMPS = 'main :is(input:not([type="hidden"]):not([aria-hidden="true"]), select, textarea, [role="combobox"], [role="radiogroup"], [role="group"])';
function champEnVue(): boolean {
  const h = window.innerHeight;
  for (const el of document.querySelectorAll(CHAMPS)) {
    const r = el.getBoundingClientRect();
    if (r.height > 0 && r.bottom > 0 && r.top < h) return true;
  }
  return false;
}

export function useChampEnVue(actif: boolean): boolean {
  const [enVue, setEnVue] = useState(false);
  useEffect(() => {
    if (!actif) return;
    let image = 0;
    const verifier = () => {
      cancelAnimationFrame(image);
      image = requestAnimationFrame(() => setEnVue(champEnVue()));
    };
    verifier();
    window.addEventListener("scroll", verifier, { passive: true });
    window.addEventListener("resize", verifier);
    return () => {
      cancelAnimationFrame(image);
      window.removeEventListener("scroll", verifier);
      window.removeEventListener("resize", verifier);
    };
  }, [actif]);
  return enVue;
}

function lireMasquee(): boolean {
  try {
    return sessionStorage.getItem(CLE_MASQUEE) === "1";
  } catch {
    return false;
  }
}

/* Barre du bas d'écran (mobile seulement, CSS) : `visible` décide la page ; la règle commune ci-dessus s'y ajoute.
   Rien n'est rendu avant la lecture de la fermeture (sessionStorage), ni après la fermeture. */
export function BarreFlottante({ locale, visible, className, children }: { locale: "fr" | "en"; visible: boolean; className?: string; children: ReactNode }) {
  const [masquee, setMasquee] = useState(true);
  useEffect(() => setMasquee(lireMasquee()), []);
  const champ = useChampEnVue(!masquee);
  if (masquee) return null;
  const montree = visible && !champ;
  const masquer = () => {
    setMasquee(true);
    try {
      sessionStorage.setItem(CLE_MASQUEE, "1");
    } catch {
      /* rien */
    }
  };
  return (
    <div className={`barre-demande${className ? ` ${className}` : ""}`} data-visible={montree || undefined} aria-hidden={!montree} inert={!montree}>
      {children}
      <Button type="button" variant="commande" size="commande" onClick={masquer} aria-label={TEXTE_CTA[locale].fermer}>
        <svg className="size-[18px]" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <path d="M5 5l10 10M15 5L5 15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </Button>
    </div>
  );
}

/* Barre collante du bas d'écran, mobile seulement (CSS), visible après la moitié de la page.
   Masquée pour la session si le lecteur la ferme. L'animation d'entrée saute avec prefers-reduced-motion (CSS).
   Sans porte (pages produit sans formulaire propre), elle mène au formulaire court « Être rappelé », sujet présélectionné. */
export function BarreDemande({ locale = "fr", porte, rappelSujet, visible: visibleImpose }: { locale?: "fr" | "en"; porte?: Porte; rappelSujet?: string; visible?: boolean }) {
  /* `visible` fourni : la page décide seule de l'affichage (aucun suivi du défilement ici). */
  const [visibleAuto, setVisible] = useState(false);
  const visible = visibleImpose ?? visibleAuto;
  const lienRappel = useRef<HTMLAnchorElement>(null);
  useRappelVu(lienRappel, "produit", visible && !porte);

  useEffect(() => {
    if (visibleImpose !== undefined || lireMasquee()) return;
    const verifier = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setVisible(max > 0 && window.scrollY / max >= 0.5);
    };
    verifier();
    window.addEventListener("scroll", verifier, { passive: true });
    window.addEventListener("resize", verifier);
    return () => {
      window.removeEventListener("scroll", verifier);
      window.removeEventListener("resize", verifier);
    };
  }, [visibleImpose]);

  /* Public qui habite surtout en France : pas d'offre de rappel collante (la condition est dite dans la page). */
  if (rappelSousCondition(porte ?? rappelSujet)) return null;
  const t = TEXTE_CTA[locale];
  return (
    <BarreFlottante locale={locale} visible={visible}>
      {porte ? (
        <a data-slot="button" className={buttonVariants({ size: "barre" })} href={lienDemande(locale, porte)}>
          {t.bouton}
        </a>
      ) : (
        <a
          ref={lienRappel}
          className={buttonVariants({ size: "barre" })}
          href={RAPPEL[locale]}
          onClick={() => {
            if (rappelSujet) ecrirePreremplissage({ ...lirePreremplissage(), besoin: [rappelSujet] });
            suivre("rappel_ouvert", { emplacement: "produit" }, true);
          }}
        >
          {TEXTE_RAPPEL[locale].tete}
        </a>
      )}
    </BarreFlottante>
  );
}
