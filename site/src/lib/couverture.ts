/* Couverture des jeux de données, comptée dans les fichiers au build : aucun nombre de cantons n'est écrit à la main dans
   un libellé (dépliant des primes repères, cartes d'outils des guides, bande de confiance). Fonctions pures, sans alias
   d'import, testées par tests/couverture.test.mts et contrôlées sur le HTML par tests/html-faits.test.mts.

   Modèle : une entrée de primes est un canton entier, ou une partie de canton (PARTIELS : le Jura bernois, seule partie
   du canton de Berne reprise). Un canton de subsides est « calculé » si son barème 2027 est publié et lisible
   (champ `calcul` de subsides-2027.json) ; les autres n'ont que des informations, sans montant. */
import RESUME from "../data/primes-2027-resume.json" with { type: "json" };
import SUBSIDES from "../data/subsides-2027.json" with { type: "json" };

type Locale = "fr" | "en";

const LETTRES: Record<Locale, string[]> = {
  fr: ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix"],
  en: ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"],
};
/* Nombre en lettres jusqu'à dix, en chiffres au-delà (masculin : « cantons »). */
export const enLettres = (n: number, l: Locale) => LETTRES[l][n] ?? String(n);

/* Parties de canton : nom avec ses articles (« le Jura bernois », « du Jura bernois »). */
export const PARTIELS: Record<string, Record<Locale, { nom: string; du: string; le: string }>> = {
  BE: {
    fr: { nom: "Jura bernois", du: "du Jura bernois", le: "le Jura bernois" },
    en: { nom: "Bernese Jura", du: "the Bernese Jura", le: "the Bernese Jura" },
  },
};

export type Couverture = { cantons: string[]; partiels: string[] };
export function couverture(codes: string[]): Couverture {
  return { cantons: codes.filter((c) => !PARTIELS[c]), partiels: codes.filter((c) => PARTIELS[c]) };
}

/* « des six cantons romands et du Jura bernois » / « the six French-speaking cantons and the Bernese Jura ». */
export function zoneDes(c: Couverture, l: Locale): string {
  const n = c.cantons.length;
  const tete = l === "en"
    ? `the ${enLettres(n, l)} French-speaking canton${n > 1 ? "s" : ""}`
    : n > 1 ? `des ${enLettres(n, l)} cantons romands` : "du canton romand";
  const queue = c.partiels.map((p) => PARTIELS[p][l].du);
  return [tete, ...queue].join(l === "en" ? " and " : " et ");
}

/* Primes repères 2027 (comparateur) : une entrée par canton ou partie de canton. */
export const CODES_PRIMES: string[] = (RESUME as { cantons: { canton: string }[] }).cantons.map((c) => c.canton);
export const COUVERTURE_PRIMES = couverture(CODES_PRIMES);
export const libelleReperes = (l: Locale) =>
  l === "en" ? `Show the reference premiums for ${zoneDes(COUVERTURE_PRIMES, l)}` : `Voir les primes repères ${zoneDes(COUVERTURE_PRIMES, l)}`;

/* Subsides 2027 : cantons calculés et cantons d'information seulement. */
type CantonSubsides = { calcul: boolean };
const SUB = (SUBSIDES as unknown as { cantons: Record<string, CantonSubsides> }).cantons;
export const SUBSIDES_CALCULES: string[] = Object.keys(SUB).filter((c) => SUB[c].calcul);
export const SUBSIDES_INFORMATION: string[] = Object.keys(SUB).filter((c) => !SUB[c].calcul);
export const libelleSubsides = (l: Locale) => {
  const total = enLettres(Object.keys(SUB).length, l);
  const calcules = enLettres(SUBSIDES_CALCULES.length, l);
  return l === "en"
    ? `Official scales for ${total} cantons, 2027 estimates for ${calcules}`
    : `Barèmes officiels de ${total} cantons romands, estimation 2027 pour ${calcules} d’entre eux`;
};
