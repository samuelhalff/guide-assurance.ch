/* Textes des délais LAMal, générés depuis le calendrier de src/lib/engines/delais.ts pour une date donnée (le jour du build,
   à Zurich). Un délai passé est dit passé, avec le prochain changement possible et sa condition ; aucun texte ne garde une
   date écrite à la main. Utilisé par les guides Markdown (jetons {{LAMAL_…}}, src/lib/content/pages.ts), l'accueil et les
   FAQ des outils. Fonctions pures, sans alias d'import, testées par tests/delais.test.mts (horloge figée). */
import { CONDITION_JUILLET, majuscule as maj, calendrierLamal, type Changement } from "./engines/delais.ts";
import { dateTexte } from "./dates.ts";

type Locale = "fr" | "en";
const N = " "; // espace fine avant ? et : (français)

const jour = (d: Date, l: Locale) => dateTexte(d, l, { jour: true });
const date = (d: Date, l: Locale) => dateTexte(d, l);
/* Délai du texte tombé un week-end ou un jour férié : le site retient le jour ouvrable qui précède (delais.ts, ouvrable). */
const weekEnd = (c: Changement, l: Locale) =>
  !c.dlLegal ? "" : l === "en" ? `, the last working day before ${dateTexte(c.dlLegal, l, { annee: false })}` : `, dernier jour ouvrable avant le ${dateTexte(c.dlLegal, l, { annee: false })}`;

export type TextesDelais = {
  /* Changement au 1er janvier, en une proposition sans majuscule ni point final (à insérer dans une phrase). */
  janvier: string;
  /* Délai passé (le cas échéant) et prochain changement au 1er janvier, en phrases complètes, avec l'article de loi. */
  essentiel: string;
  /* Question et réponse de FAQ (guide assurance maladie). */
  faq: { q: string; a: string };
  /* Paragraphes Markdown du guide assurance maladie (« Quand changer de caisse maladie ? »). */
  paragraphes: string;
  /* Accueil : titre et texte de la section, échéance LAMal mise en avant (la prochaine encore possible). */
  accueil: { titre: string; texte: string; points: { quand: string; texte: string }[]; echeance: { date: string; an: string; quoi: string } };
};

export function textesDelais(today: Date, l: Locale): TextesDelais {
  const { echu, janvier: jan, juillet: jul } = calendrierLamal(today);
  const en = l === "en";
  const julAvant = jul.debut < jan.debut;

  const janvierUp = en
    ? `for a change on ${date(jan.debut, l)}, the letter must be received by ${jour(jan.dl, l)} at the latest${weekEnd(jan, l)}`
    : `pour un changement au ${date(jan.debut, l)}, la lettre doit être reçue au plus tard le ${jour(jan.dl, l)}${weekEnd(jan, l)}`;
  const janvier = !echu ? janvierUp
    : en ? `the deadline for a change on ${date(echu.debut, l)} passed on ${jour(echu.dl, l)}; ${janvierUp}`
    : `le délai pour un changement au ${date(echu.debut, l)} a expiré le ${jour(echu.dl, l)}${N}; ${janvierUp}`;

  const phraseEchu = !echu ? "" : en
    ? `The deadline for a change on ${date(echu.debut, l)} passed on ${jour(echu.dl, l)}: a letter received after that date only counts for the following change date.`
    : `Le délai pour un changement au ${date(echu.debut, l)} a expiré le ${jour(echu.dl, l)}${N}: une lettre reçue après cette date ne vaut que pour l’échéance suivante.`;
  const phraseJan = en
    ? `For a change on ${date(jan.debut, l)}, the insurer must receive your cancellation by ${jour(jan.dl, l)} at the latest${weekEnd(jan, l)} (art. 7 para. 2 LAMal).`
    : `Pour un changement au ${date(jan.debut, l)}, l’assureur doit recevoir la résiliation au plus tard le ${jour(jan.dl, l)}${weekEnd(jan, l)} (art. 7, al. 2, LAMal).`;
  const phraseJul = en
    ? `${maj(CONDITION_JUILLET.en.avec)}, a change on ${date(jul.debut, l)} ${echu ? "is still possible" : "is also possible"} if the insurer receives the letter by ${jour(jul.dl, l)} at the latest${weekEnd(jul, l)} (art. 7 para. 1 LAMal; art. 94 para. 2 OAMal).`
    : `${maj(CONDITION_JUILLET.fr.avec)}, un changement au ${date(jul.debut, l)} ${echu ? "reste possible" : "est aussi possible"} si l’assureur reçoit la lettre au plus tard le ${jour(jul.dl, l)}${weekEnd(jul, l)} (art. 7, al. 1, LAMal${N}; art. 94, al. 2, OAMal).`;
  const cachet = en ? "The postmark does not count." : "Le cachet postal ne compte pas.";
  const ordre = julAvant ? [phraseEchu, phraseJul, phraseJan] : [phraseEchu, phraseJan, phraseJul];
  const faq = {
    q: en ? "What is the deadline to cancel your health insurer?" : `Jusqu’à quand résilier sa caisse maladie${N}?`,
    a: [...ordre, cachet].filter(Boolean).join(" "),
  };

  const parJan = en
    ? `For a change on ${date(jan.debut, l)}, the notice period is one month after the new premium is announced (art. 7 para. 2 LAMal), so your letter must be received by **${jour(jan.dl, l)}** at the latest${weekEnd(jan, l)}.`
    : `Pour un changement au ${date(jan.debut, l)}, le préavis est d’un mois après l’annonce de la nouvelle prime (art. 7, al. 2, LAMal)${N}: votre lettre doit être reçue au plus tard le **${jour(jan.dl, l)}**${weekEnd(jan, l)}.`;
  const parJul = en
    ? `A change on ${date(jul.debut, l)} requires 3 months’ notice, meaning a letter received by ${jour(jul.dl, l)} at the latest${weekEnd(jul, l)} (art. 7 para. 1 LAMal). It is possible only ${CONDITION_JUILLET.en.avec} (art. 94 para. 2 OAMal).`
    : `Un changement au ${date(jul.debut, l)} demande un préavis de 3 mois, donc une lettre reçue au plus tard le ${jour(jul.dl, l)}${weekEnd(jul, l)} (art. 7, al. 1, LAMal). Il n’est possible qu’${CONDITION_JUILLET.fr.avec} (art. 94, al. 2, OAMal).`;
  const paragraphes = (julAvant ? [phraseEchu, parJul, parJan] : [phraseEchu, parJan, parJul]).filter(Boolean).join("\n\n");

  /* Accueil : l'échéance mise en avant est la prochaine encore possible ; sa condition est dite quand elle en a une. */
  const proche = julAvant ? jul : jan;
  const jj = (d: Date) => `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}`;
  /* Délai passé : trois points datés (échéance passée, 1er juillet sous condition, prochain 1er janvier). */
  const quand = (c: Changement) => (en ? `On ${date(c.debut, l)}` : `Au ${date(c.debut, l)}`);
  const points = !echu ? [] : [
    { quand: quand(echu), texte: phraseEchu },
    ...(julAvant ? [{ quand: quand(jul), texte: phraseJul }] : []),
    { quand: quand(jan), texte: en
      ? `Otherwise, the next change is on ${date(jan.debut, l)}, with a letter received by ${jour(jan.dl, l)} at the latest${weekEnd(jan, l)} (art. 7 para. 2 LAMal).`
      : `Sinon, le prochain changement est au ${date(jan.debut, l)}, avec une lettre reçue au plus tard le ${jour(jan.dl, l)}${weekEnd(jan, l)} (art. 7, al. 2, LAMal).` },
  ];
  const accueil = {
    titre: echu
      ? en ? `When can you still change health insurer after ${dateTexte(echu.dl, l, { annee: false })}?` : `Quand changer de caisse maladie après le ${dateTexte(echu.dl, l, { annee: false })}${N}?`
      : en ? `When is the deadline to change health insurer for ${jan.debut.getFullYear()}?` : `Jusqu’à quand changer de caisse maladie pour ${jan.debut.getFullYear()}${N}?`,
    texte: echu
      ? points.map((p) => p.texte).join(" ")
      : en
        ? `Your insurer must receive your cancellation letter by ${jour(jan.dl, l)} at the latest${weekEnd(jan, l)} for a change on ${date(jan.debut, l)} (art. 7 LAMal).`
        : `Votre caisse doit recevoir votre lettre de résiliation au plus tard le ${jour(jan.dl, l)}${weekEnd(jan, l)} pour un changement au ${date(jan.debut, l)} (art. 7 LAMal).`,
    points,
    echeance: {
      date: jj(proche.dl),
      an: `.${proche.dl.getFullYear()}`,
      quoi: proche.franchise300
        ? en ? `Basic insurance (LAMal), ${CONDITION_JUILLET.en.court} and free choice of doctor: letter received by this date for a change on ${dateTexte(proche.debut, l, { annee: false })}` : `Assurance de base (LAMal), ${CONDITION_JUILLET.fr.court} et libre choix du médecin${N}: lettre reçue ce jour-là au plus tard, pour un changement au ${dateTexte(proche.debut, l, { annee: false })}`
        : en ? "Basic insurance (LAMal): letter received by this date at the latest" : `Assurance de base (LAMal)${N}: lettre reçue ce jour-là au plus tard`,
    },
  };

  const essentiel = [phraseEchu, phraseJan].filter(Boolean).join(" ");
  return { janvier, essentiel, faq, paragraphes, accueil };
}

/* Jetons des guides Markdown, remplacés à la lecture (src/lib/content/pages.ts). Texte sans guillemet droit (front matter YAML). */
export function remplacementsDelais(l: Locale, today: Date): Record<string, string> {
  const t = textesDelais(today, l);
  return {
    "{{LAMAL_JANVIER}}": t.janvier,
    "{{LAMAL_JANVIER_MAJ}}": maj(t.janvier),
    "{{LAMAL_ESSENTIEL}}": t.essentiel,
    "{{LAMAL_FAQ_Q}}": t.faq.q,
    "{{LAMAL_FAQ_R}}": t.faq.a,
    "{{LAMAL_PARAGRAPHES}}": t.paragraphes,
  };
}

/* Dernier jour (au plus tard `today`) où les textes des délais ont changé : un délai passé (« a expiré ») ou un nouveau
   changement possible change le fond d'une page qui les reprend. Sa date de modification ne peut pas être antérieure
   (guides à jetons {{LAMAL_…}}, accueil, comparateur ; tests/delais.test.mts). Recherche sur 400 jours au plus. */
/* jetons : seulement les fragments qu'une page reprend (un guide qui ne cite que {{LAMAL_JANVIER}} ne change pas de date quand
   un autre fragment change). Sans liste : tous les fragments. */
export function changementDelais(today: Date, l: Locale = "fr", jetons?: readonly string[]): string {
  const garder = (r: Record<string, string>) => (jetons ? jetons.map((k) => r[k] ?? "") : r);
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  let d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let t = JSON.stringify(garder(remplacementsDelais(l, d)));
  for (let i = 0; i < 400; i++) {
    const veille = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
    const tv = JSON.stringify(garder(remplacementsDelais(l, veille)));
    if (tv !== t) return iso(d);
    d = veille;
    t = tv;
  }
  return iso(d);
}
