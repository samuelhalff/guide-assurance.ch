/* Ce que transmet une demande de rappel faite depuis le comparateur de primes (bloc « Recevoir des offres »), en plus du
   nom, du numéro et du créneau. Liste tenue à jour avec le code qui construit la demande (demande-comparateur.ts) : un test
   (tests/demande-envoi.test.mts) compare ces clés à celles de la demande réellement construite. Module léger, sans
   dépendance, pour que la page du comparateur puisse citer la liste sans charger le formulaire. */
export const CHAMPS_PROFIL_COMPARATEUR = ["livesInSwitzerland", "npa", "birthYear", "householdSize", "comparateur"] as const;
export type ChampProfil = (typeof CHAMPS_PROFIL_COMPARATEUR)[number];

const LIBELLES: Record<"fr" | "en", Record<ChampProfil, string>> = {
  fr: {
    livesInSwitzerland: "votre réponse à « J’habite en Suisse »",
    npa: "le NPA",
    birthYear: "l’année de naissance de la première personne",
    householdSize: "le nombre de personnes (4 pour quatre ou plus)",
    comparateur: "l’année de naissance, la franchise et la couverture accident de chaque personne",
  },
  en: {
    livesInSwitzerland: "your answer to “I live in Switzerland”",
    npa: "the postcode",
    birthYear: "the first person’s year of birth",
    householdSize: "the number of people (4 for four or more)",
    comparateur: "each person’s year of birth, deductible and accident cover",
  },
};
const joindre = (l: string[], et: string) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} ${et} ${l[l.length - 1]}`);
export const listeChampsProfil = (locale: "fr" | "en") => joindre(CHAMPS_PROFIL_COMPARATEUR.map((c) => LIBELLES[locale][c]), locale === "fr" ? "et" : "and");

/* Phrase de confidentialité du comparateur : vraie dans les deux cas (calcul seul, ou demande de rappel). */
export const PHRASE_PRIVEE_COMPARATEUR = {
  fr: `Le calcul se fait dans votre navigateur : nous ne recevons ni votre NPA ni votre âge. Ils ne nous parviennent que si vous demandez à être rappelé, et la demande transmet alors, avec votre nom et votre numéro, ${listeChampsProfil("fr")}.`,
  en: `The calculation runs in your browser: we receive neither your postcode nor your age. We only receive them if you ask for a call back; the request then sends, with your name and number, ${listeChampsProfil("en")}.`,
} as const;
