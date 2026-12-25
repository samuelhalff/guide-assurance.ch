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
    confirmer: "J’habite en Suisse",
    confirmerErreur: "Cochez cette case si vous habitez en Suisse.",
  },
  en: {
    condition: "For now, our advisers only call back people who live in Switzerland.",
    france: "If you live in France:",
    suisseQ: "Do you live in Switzerland?",
    suisseLien: "Compare with an adviser",
    confirmer: "I live in Switzerland",
    confirmerErreur: "Tick this box if you live in Switzerland.",
  },
} as const;

/* ===== Résidence : jamais supposée =====
   Une demande ne déclare « J’habite en Suisse » (residence.livesInSwitzerland) que si le visiteur l'a confirmé dans le
   parcours même : case « J’habite en Suisse » (formulaire court, bloc d'offres, assistant) ou réponse « Oui » à la
   question du formulaire complet. Un NPA prérempli (lien, autre outil) n'est jamais une confirmation. Un sujet au public
   surtout en France (porte frontaliers, ou sujet « frontaliers » du rappel, même déduit par l'assistant) exige aussi la
   confirmation, avec ou sans NPA. Contrôle unique à l'envoi : refusResidence (appelé par envoyerDemande, demande-envoi.ts). */
export type DemandeResidence = { porte: string; besoin: readonly string[]; residence?: { livesInSwitzerland: true } };
export const sujetSousCondition = (d: Pick<DemandeResidence, "porte" | "besoin">): boolean => rappelSousCondition(d.porte) || d.besoin.some((b) => rappelSousCondition(b));
export function refusResidence(d: DemandeResidence, confirmation: { habiteSuisse: boolean }): "residence" | null {
  if (confirmation.habiteSuisse === true) return null;
  return d.residence || sujetSousCondition(d) ? "residence" : null;
}

/* Résidence d'une demande courte (formulaire « Être rappelé », assistant) : le NPA tapé ne part qu'avec la case cochée ;
   `exiger` (sujet sous condition) : sans la case, rien ne part. */
export type ResidenceCourte = { livesInSwitzerland: true; npa: string };
export function residenceDemande({ exiger, habiteSuisse, npa }: { exiger: boolean; habiteSuisse: boolean; npa: string }): { refus: "residence" } | { residence?: ResidenceCourte } {
  if (exiger && !habiteSuisse) return { refus: "residence" };
  return habiteSuisse && /^\d{4}$/.test(npa) ? { residence: { livesInSwitzerland: true, npa } } : {};
}
