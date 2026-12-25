/* Dates des jeux de données, lues dans les fichiers eux-mêmes : un relevé automatique (infra/refresh) qui
   réécrit un fichier déplace la date des pages qui en dépendent (dateModified, « Mis à jour le… », sitemap,
   llms.txt) sans retouche à la main. Les guides Markdown gardent leur date `updated`. */
import { DATE_PRIMES } from "@/lib/date-primes";
import { changementDelais } from "@/lib/delais-textes";
import { aujourdhuiZurich } from "@/lib/engines/delais";
import IMPOTS from "@/data/impots-2026.json";
import { RELEVE_LE } from "@/lib/taux3a";
import { RELEVE_LE as RELEVE_LE_LP } from "@/lib/tauxlp";
import { FRAIS_DERNIERE_LECTURE } from "@/lib/frais3a";
import ASSUREURS3A from "@/data/assureurs-3a-3b.json";
/* Frais du 3e pilier : la lecture la plus récente (un compte relu après le relevé commun avance la date). */
export const DATE_FRAIS_3A: string = FRAIS_DERNIERE_LECTURE;
export const DATE_ASSUREURS_3A: string = ASSUREURS3A.lu_le;
import H3A from "@/data/taux-3a-historique.json";
import SNB from "@/data/snb-taux-prevoyance.json";
import ARCH3A from "@/data/taux-3a-archives.json";
/* Statistique mensuelle de la BNS (taux 3a et de libre passage), date de publication par la BNS. */
export const DATE_SNB: string = SNB.publie_le;

export const maxIso = (...d: string[]) => d.reduce((a, b) => (b > a ? b : a));

export { DATE_PRIMES };
/* Taux 3a : dernier relevé hebdomadaire de l'historique (lib/taux3a.ts), même quand aucun taux n'a changé. */
export const DATE_TAUX_3A = RELEVE_LE;
/* Barèmes d'impôt (calculateur d'économie d'impôt 3a). */
export const DATE_IMPOTS = IMPOTS.lu_le;

/* Date du dernier changement de fond du texte de chaque page TSX (règles, chiffres, questions ; pas une retouche de
   forme ni un bouton) : à avancer à la main quand ce texte change. Combinée à la date des données, elle donne
   dateModified, « Mis à jour le… », le sitemap et les images de partage. Les guides Markdown ont leur `updated`. */
export const DATE_TEXTE = {
  accueil: "2026-12-25", // confidentialité : ce que transmet une demande de rappel
  comparateur: "2026-12-25", // réponse sur la résiliation : changement au 1er juillet ; source priminfo en lien
  subsides: "2026-12-25", // Genève : plafond à la prime effective ; Fribourg : limite du parent seul ; années des jeunes adultes
  primesUe: "2026-11-24", // page des primes UE/AELE/UK créée (OFSP, Prämien_EU)
  simulateur: "2026-12-25", // confidentialité : ce que transmet une demande de rappel
  lettre: "2026-11-22",
  taux3a: "2026-12-25", // frais de sortie gratuits classés compte par compte ; taux repris d’un relevé antérieur signalés
  tauxLibrePassage: "2026-11-25", // série mensuelle de la BNS depuis 2017 ajoutée
  assurance3a: "2026-11-23", // page 3a et 3b auprès d'un assureur créée
  impot3a: "2026-11-23", // canton du Jura ajouté
  outils: "2026-12-25", // confidentialité : ce que transmet une demande de rappel
  sommeMenage: "2026-11-23", // calculateur de la somme d'assurance ménage créé
  garantiesPj: "2026-11-23", // tableau des garanties de protection juridique créé (CGA lues le 23.11.2026)
  caissesChiffres: "2026-11-24", // tableau des caisses maladie en chiffres créé (OFSP, statistique 2024)
  guides: "2026-11-23", // questions fréquentes ajoutées ; la liste suit aussi la date des guides (lib/content/pages.ts)
} as const;

/* Date de modification d'une page outil : la plus récente entre son texte et ses données. */
/* Textes des délais LAMal (calculés) : dernier jour où ils ont changé (accueil et comparateur les reprennent). */
export const DATE_DELAIS = changementDelais(aujourdhuiZurich());
export const DATE_PAGE = {
  comparateur: maxIso(DATE_TEXTE.comparateur, DATE_PRIMES, DATE_DELAIS),
  taux3a: maxIso(DATE_TEXTE.taux3a, DATE_TAUX_3A, DATE_FRAIS_3A),
  tauxLibrePassage: maxIso(DATE_TEXTE.tauxLibrePassage, RELEVE_LE_LP, DATE_SNB),
  assurance3a: maxIso(DATE_TEXTE.assurance3a, DATE_ASSUREURS_3A),
  impot3a: maxIso(DATE_TEXTE.impot3a, DATE_IMPOTS),
  primesUe: DATE_TEXTE.primesUe,
  subsides: DATE_TEXTE.subsides,
  simulateur: DATE_TEXTE.simulateur,
  lettre: maxIso(DATE_TEXTE.lettre, DATE_DELAIS),
  sommeMenage: DATE_TEXTE.sommeMenage,
  garantiesPj: DATE_TEXTE.garantiesPj,
  caissesChiffres: DATE_TEXTE.caissesChiffres,
  /* L'accueil affiche les primes moyennes et les taux 3a. */
  accueil: maxIso(DATE_TEXTE.accueil, DATE_PRIMES, DATE_TAUX_3A, DATE_DELAIS),
} as const;

/* Pages de données (régions de primes, chiffres clés, historique 3a, économie d'impôt par commune). */
const DERNIER_RELEVE_3A = H3A.releves.map((r) => r.date).reduce((a, b) => (b > a ? b : a));
export const DATE_HISTORIQUE_3A = DERNIER_RELEVE_3A;
export const DATE_PAGE_DONNEES = {
  regions: maxIso("2026-11-23", DATE_PRIMES),
  historique3a: maxIso("2026-11-25", DERNIER_RELEVE_3A, DATE_SNB, ARCH3A.genere_le), // série mensuelle de la BNS ajoutée le 25.11.2026
  communes3a: maxIso("2026-11-23", DATE_IMPOTS),
  chiffres: maxIso("2026-12-25", DATE_PRIMES, DATE_TAUX_3A, DATE_IMPOTS, DATE_SNB, DATE_DELAIS), // droit d’option réservé aux ressortissants suisses et de l’UE ; délais calculés
} as const;
/* « Outils et chiffres » : reprend les chiffres des outils et des pages de données. */
export const DATE_PAGE_OUTILS = maxIso(DATE_TEXTE.outils, DATE_PAGE.accueil, DATE_PAGE_DONNEES.chiffres, DATE_PAGE_DONNEES.historique3a);
/* Licence des agrégats publiés par Guide Assurance (CSV des pages de données, dépôt public) : CC BY 4.0, en
   citant les sources (OFSP, pages des banques, administrations fiscales). */
export const LICENCE_DONNEES = "https://creativecommons.org/licenses/by/4.0/";
