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

/* Simulateur frontalier : ce que reprend une demande de rappel faite depuis le simulateur (préremplissage du formulaire,
   simulateur-frontalier.tsx, fonction prerempli ; tests/demande-envoi.test.mts compare ces clés au code). Jamais de revenu. */
export const CHAMPS_PROFIL_FRONTALIER = ["besoin", "birthYear", "householdSize"] as const;
const LIBELLES_FRONTALIER: Record<"fr" | "en", Record<(typeof CHAMPS_PROFIL_FRONTALIER)[number], string>> = {
  fr: { besoin: "votre situation (droit d’option encore ouvert ou déjà exercé)", birthYear: "votre année de naissance", householdSize: "le nombre de personnes du foyer (4 pour quatre ou plus)" },
  en: { besoin: "your situation (option still open or already used)", birthYear: "your year of birth", householdSize: "the number of people in the household (4 for four or more)" },
};
export const listeChampsFrontalier = (locale: "fr" | "en") => joindre(CHAMPS_PROFIL_FRONTALIER.map((c) => LIBELLES_FRONTALIER[locale][c]), locale === "fr" ? "et" : "and");

export const PHRASE_PRIVEE_FRONTALIER = {
  fr: `Le calcul se fait dans votre navigateur : ce que vous saisissez ne nous parvient pas. Si vous habitez en Suisse et demandez à être rappelé (nos conseillers ne rappellent que les personnes qui habitent en Suisse), la demande transmet, avec votre nom et votre numéro, ${listeChampsFrontalier("fr")}, jamais vos revenus.`,
  en: `The calculation runs in your browser: what you enter does not reach us. If you live in Switzerland and ask for a call back (our advisers only call back people who live in Switzerland), the request sends, with your name and number, ${listeChampsFrontalier("en")}, never your income.`,
} as const;

/* Phrase commune à tous les outils (accueil, page des outils, guides, llms.txt) : vraie pour chacun, y compris ceux dont une
   demande de rappel reprend une partie du profil (comparateur, simulateur frontalier). Les éléments cités sont dérivés de
   l'union des deux listes ci-dessus (CHAMPS_PROFIL_OUTILS) : un champ ajouté à l'une d'elles sans libellé court ne compile
   pas, et tests/demande-envoi.test.mts vérifie que chaque libellé figure dans la phrase. Aucun outil ne transmet un revenu. */
export const CHAMPS_PROFIL_OUTILS = [...new Set([...CHAMPS_PROFIL_COMPARATEUR, ...CHAMPS_PROFIL_FRONTALIER])] as (ChampProfil | (typeof CHAMPS_PROFIL_FRONTALIER)[number])[];
export const COURTS_CHAMPS: Record<"fr" | "en", Record<(typeof CHAMPS_PROFIL_OUTILS)[number], string>> = {
  fr: {
    livesInSwitzerland: "réponse à « J’habite en Suisse »",
    npa: "NPA",
    birthYear: "années de naissance",
    householdSize: "taille du foyer",
    comparateur: "franchise et couverture accident",
    besoin: "situation de frontalier (droit d’option ouvert ou exercé)",
  },
  en: {
    livesInSwitzerland: "answer to “I live in Switzerland”",
    npa: "postcode",
    birthYear: "years of birth",
    householdSize: "household size",
    comparateur: "deductible and accident cover",
    besoin: "cross-border situation (option open or used)",
  },
};
const courts = (l: "fr" | "en") => joindre(CHAMPS_PROFIL_OUTILS.map((c) => COURTS_CHAMPS[l][c]), l === "fr" ? "et" : "and");
export const PHRASE_PRIVEE_OUTILS = {
  fr: `Les calculs se font dans votre navigateur et les chiffres saisis ne nous parviennent pas. Seule une demande de rappel, si vous la faites, nous transmet votre nom, votre numéro et une partie du profil saisi (${courts("fr")}), jamais vos revenus.`,
  en: `Calculations run in your browser and the figures you enter do not reach us. Only a call-back request, if you make one, sends us your name, your number and part of the profile you entered (${courts("en")}), never your income.`,
} as const;

/* Jetons des pages Markdown (src/lib/content/pages.ts) : phrase commune, ou phrase propre au simulateur frontalier pour
   les guides qui ne présentent que lui. */
export const remplacementsPrive = (locale: "fr" | "en"): Record<string, string> => ({
  "{{PRIVE_OUTILS}}": PHRASE_PRIVEE_OUTILS[locale],
  "{{PRIVE_FRONTALIER}}": PHRASE_PRIVEE_FRONTALIER[locale],
});
