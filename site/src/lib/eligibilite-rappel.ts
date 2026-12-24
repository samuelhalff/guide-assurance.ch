import { ESPACE_FINE as NNBSP } from "./nombres.ts";

/* ===== Qui peut être rappelé =====
   Un conseiller ne rappelle que les personnes qui habitent en Suisse : le contrat de demande l'impose
   (shared/demande : residence.livesInSwitzerland = true, et « J'habite en Suisse » = non → écran d'information,
   aucune demande). Les parcours dont le public habite surtout en France (porte et sujet « frontaliers » : guide,
   simulateur, tête de page, barre collante) ne proposent donc pas le rappel d'emblée : ils disent d'abord la condition,
   gardent le résultat et renvoient aux ressources utiles du site ; le formulaire reste ouvert à qui habite en Suisse.
   Cette règle dit seulement où l'offre s'affiche, elle ne change pas qui peut demander. */
export const PUBLIC_HORS_SUISSE = ["frontaliers"] as const;
export const rappelSousCondition = (code: string | undefined): boolean => (PUBLIC_HORS_SUISSE as readonly string[]).includes(code ?? "");

/* Ressources utiles à qui habite en France, toutes publiées sur le site (contrôlées par check-links au build). */
export const RESSOURCES_HORS_SUISSE = {
  fr: [
    { href: "/simulateur-frontalier/", texte: "Ouvrir le simulateur frontalier" },
    { href: "/frontaliers/", texte: "Lire le guide des frontaliers" },
    { href: "/assurance-maladie/primes-ue-aele/", texte: "Primes LAMal 2027 des résidents de l’UE et de l’AELE" },
  ],
  en: [
    { href: "/en/cross-border-calculator/", texte: "Open the cross-border calculator" },
    { href: "/en/cross-border-workers/", texte: "Read the cross-border guide" },
    { href: "/en/health-insurance/eu-efta-premiums/", texte: "2027 Swiss health premiums for EU and EFTA residents" },
  ],
} as const;

export const TEXTE_RESIDENCE = {
  fr: {
    condition: "Pour l’instant, nos conseillers rappellent seulement les personnes qui habitent en Suisse.",
    france: `Si vous habitez en France${NNBSP}:`,
    suisseQ: `Vous habitez en Suisse${NNBSP}?`,
    suisseLien: "Comparer avec un conseiller",
  },
  en: {
    condition: "For now, our advisers only call back people who live in Switzerland.",
    france: "If you live in France:",
    suisseQ: "Do you live in Switzerland?",
    suisseLien: "Compare with an adviser",
  },
} as const;
