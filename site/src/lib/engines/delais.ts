/* Délais de résiliation, assurance maladie suisse. Fonctions pures, testées par tests/delais.test.mjs.
   Toutes les dates sont des Date locales à minuit. Sources vérifiées dans Fedlex le 22.11.2026 :
   art. 7 al. 1-2 LAMal ; art. 94 al. 2 et 100 al. 3 OAMal ; art. 35a LCA. */
import { d0, dim } from "../dates.ts";

const JOUR = 864e5;
type Cand = { fin: Date; dl: Date; base?: string; dlLegal?: Date };
export type Resultat = {
  fin: Date | null; dl: Date | null; poster: Date | null; manque: Cand | null;
  /* Date du texte quand elle tombe un week-end ou un jour férié national (feries) : dl est alors le jour ouvrable qui précède. */
  dlLegal?: Date | null;
  base: string; incertain: string[]; premiere?: Date | null;
};
const finDeMois = (d: Date) => d.getDate() === dim(d.getFullYear(), d.getMonth());

/* Recule de n mois. Une fin de mois reste une fin de mois (31.12 - 3 mois = 30.09). */
export function moinsMois(d: Date, n: number): Date {
  let m = d.getMonth() - n, y = d.getFullYear();
  while (m < 0) { m += 12; y--; }
  return new Date(y, m, finDeMois(d) ? dim(y, m) : Math.min(d.getDate(), dim(y, m)));
}
/* Même jour, k années plus tard ; un 29 février devient 28 février les années non bissextiles. */
export function plusAns(d: Date, k: number): Date {
  const y = d.getFullYear() + k, m = d.getMonth();
  return new Date(y, m, finDeMois(d) ? dim(y, m) : Math.min(d.getDate(), dim(y, m)));
}
const jourAvant = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
export const jours = (a: Date, b: Date) => Math.round((d0(b).getTime() - d0(a).getTime()) / JOUR);
/* Dimanche de Pâques (calendrier grégorien, algorithme anonyme de Meeus/Jones/Butcher). */
export function paques(y: number): Date {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31), jour = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, mois - 1, jour);
}
/* Jours fériés retenus (prudence) : Nouvel An, 2 janvier (Berchtold, férié notamment à Genève et Vaud), Vendredi saint,
   lundi de Pâques, Ascension, lundi de Pentecôte, 1er août, Noël et 26 décembre. Les autres fériés cantonaux ne sont pas
   pris en compte. */
export function feries(y: number): Date[] {
  const p = paques(y);
  const rel = (n: number) => new Date(y, p.getMonth(), p.getDate() + n);
  return [new Date(y, 0, 1), new Date(y, 0, 2), rel(-2), rel(1), rel(39), rel(50), new Date(y, 7, 1), new Date(y, 11, 25), new Date(y, 11, 26)];
}
export const estFerie = (d: Date) => feries(d.getFullYear()).some((f) => f.getTime() === d0(d).getTime());
/* Réception : un assureur ne reçoit pas de courrier le week-end ni les jours fériés. Une date qui tombe un samedi, un
   dimanche ou un jour férié retenu (feries) est avancée au jour ouvrable qui précède (prudence). */
export function ouvrable(d: Date): Date {
  let x = d0(d);
  while (x.getDay() === 0 || x.getDay() === 6 || estFerie(x)) x = jourAvant(x);
  return x;
}
const cand = (fin: Date, legal: Date, base?: string): Cand => {
  const dl = ouvrable(legal);
  return { fin, dl, base, ...(dl.getTime() !== legal.getTime() ? { dlLegal: legal } : {}) };
};

/* Date conseillée pour poster : 7 jours avant la date de réception (marge de Guide Assurance, pas une règle légale). */
export const aPoster = (dl: Date) => new Date(dl.getFullYear(), dl.getMonth(), dl.getDate() - 7);

/* Choisit la première échéance encore possible et signale celle qu'on vient de manquer. */
function choisir(today: Date, cands: Cand[]) {
  cands.sort((a, b) => a.fin.getTime() - b.fin.getTime());
  let ok: Cand | null = null, manque: Cand | null = null;
  for (const c of cands) {
    if (c.fin < today) continue;
    if (c.dl >= today) { ok = c; break; }
    if (!manque) manque = c;
  }
  return { ok, manque };
}

/* Changement au 1er juillet (fin de semestre) : seulement avec la franchise ordinaire, 300 CHF pour un adulte et 0 CHF
   pour un enfant, et le modèle standard (libre choix du médecin) ; une franchise à option (même 300 CHF pour un enfant),
   un modèle alternatif (médecin de famille, HMO, télémédecine) ou une assurance avec bonus ne permet de changer qu'en fin d'année (art. 7, al. 1, LAMal ; art. 94, al. 2, OAMal ; FAQ
   priminfo.admin.ch). Formulation unique, reprise par tous les textes qui disent cette condition. */
export const CONDITION_JUILLET = {
  fr: {
    avec: "avec la franchise ordinaire (300 CHF pour un adulte, 0 CHF pour un enfant) et le modèle standard (libre choix du médecin, sans modèle alternatif ni bonus)",
    libelle: "Franchise ordinaire (300 CHF pour un adulte, 0 CHF pour un enfant) et modèle standard, avec libre choix du médecin",
    court: "franchise ordinaire et modèle standard",
  },
  en: {
    avec: "with the ordinary deductible (CHF 300 for an adult, CHF 0 for a child) and the standard model (free choice of doctor, no alternative model or bonus insurance)",
    libelle: "Ordinary deductible (CHF 300 for an adult, CHF 0 for a child) and standard model, with free choice of doctor",
    court: "ordinary deductible and standard model",
  },
} as const;

export const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/* LAMal. std = franchise ordinaire et libre choix du médecin (CONDITION_JUILLET). */
export function lamal(todayIn: Date, std: boolean): Resultat {
  const today = d0(todayIn);
  const c: Cand[] = [], y = today.getFullYear();
  for (let Y = y; Y <= y + 2; Y++) {
    c.push(cand(new Date(Y, 11, 31), new Date(Y, 10, 30), std ? 'Art. 7, al. 2, LAMal.' : 'Art. 7, al. 2, LAMal ; art. 94 et 100 OAMal.'));
    if (std) c.push(cand(new Date(Y, 5, 30), new Date(Y, 2, 31), 'Art. 7, al. 1, LAMal.'));
  }
  const r = choisir(today, c);
  const ok = r.ok!;
  return { fin: ok.fin, dl: ok.dl, dlLegal: ok.dlLegal ?? null, poster: aPoster(ok.dl), manque: r.manque, base: ok.base!, incertain: [] };
}

export type OptionsLCA = { echeance?: Date | null; debut?: Date | null; preavis?: number; annuel?: boolean };
/* LCA. echeance : échéance annuelle de la police ; debut : début du contrat ; preavis : mois (3 par défaut) ;
   annuel : true si les conditions générales permettent de résilier chaque année. */
export function lca(todayIn: Date, o: OptionsLCA): Resultat {
  const today = d0(todayIn);
  const preavis = o.preavis || 3, incertain: string[] = [];
  const E = o.echeance ? d0(o.echeance) : (o.debut ? jourAvant(plusAns(d0(o.debut), 1)) : null);
  if (!E) return { fin: null, dl: null, poster: null, manque: null, base: 'Art. 35a LCA.', incertain: ['echeance'] };
  /* Fins annuelles possibles, de l'an passé à dans six ans */
  let c: Cand[] = [];
  const k0 = today.getFullYear() - E.getFullYear() - 1;
  for (let k = k0; k <= k0 + 8; k++) {
    const fin = plusAns(E, k);
    c.push(cand(fin, moinsMois(fin, preavis)));
  }
  /* Art. 35a al. 1 : pas avant la fin de la 3e année, sauf clause plus favorable (al. 2) */
  let premiere: Date | null = null;
  if (!o.annuel) {
    if (o.debut) {
      const p = jourAvant(plusAns(d0(o.debut), 3));
      premiere = p;
      c = c.filter((x) => x.fin >= p);
    } else incertain.push('debut');
  }
  if (preavis !== 3) incertain.push('preavis');
  const r = choisir(today, c);
  if (!r.ok) return { fin: null, dl: null, poster: null, manque: r.manque, base: 'Art. 35a LCA.', incertain: incertain.concat('aucune') };
  return { fin: r.ok.fin, dl: r.ok.dl, dlLegal: r.ok.dlLegal ?? null, poster: aPoster(r.ok.dl), manque: r.manque, premiere,
    base: o.annuel ? 'Vos conditions générales ; art. 35a, al. 2, LCA.' : 'Art. 35a, al. 1, LCA.', incertain };
}

/* ---------- Calendrier LAMal à une date donnée (pages statiques, encadrés, FAQ) ----------
   Le HTML statique est figé au jour du build, à Zurich : aujourdhuiZurich() donne ce jour, quel que soit le fuseau de la
   machine de build. Un délai passé n'est jamais présenté comme à venir : `echu` est le changement au 1er janvier dont le
   délai vient d'expirer (en décembre), `janvier` le prochain changement au 1er janvier encore possible, `juillet` le
   prochain changement au 1er juillet encore possible, réservé à la franchise ordinaire avec libre choix du médecin (CONDITION_JUILLET)
   (art. 7, al. 1, LAMal ; art. 94, al. 2, OAMal). Tests : tests/delais.test.mts (horloge figée). */
export function aujourdhuiZurich(maintenant: Date = new Date()): Date {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(maintenant);
  const v = (t: string) => Number(p.find((x) => x.type === t)!.value);
  return new Date(v("year"), v("month") - 1, v("day"));
}

/* Même jour au format AAAA-MM-JJ (date initiale passée du HTML statique aux calculateurs). */
export const isoZurich = (maintenant: Date = new Date()): string => {
  const d = aujourdhuiZurich(maintenant);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export type Changement = { debut: Date; dl: Date; dlLegal: Date | null; franchise300: boolean };
export type CalendrierLamal = { echu: Changement | null; janvier: Changement; juillet: Changement };
const lendemain = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
const changement = (c: { fin: Date; dl: Date; dlLegal?: Date | null }, franchise300: boolean): Changement =>
  ({ debut: lendemain(c.fin), dl: c.dl, dlLegal: c.dlLegal ?? null, franchise300 });

export function calendrierLamal(todayIn: Date): CalendrierLamal {
  const today = d0(todayIn);
  const r = lamal(today, false);
  const janvier = changement({ fin: r.fin!, dl: r.dl!, dlLegal: r.dlLegal }, false);
  const echu = r.manque ? changement(r.manque, false) : null;
  let juillet: Changement | null = null;
  for (let Y = today.getFullYear(); !juillet; Y++) {
    const c = cand(new Date(Y, 5, 30), new Date(Y, 2, 31));
    if (c.dl >= today) juillet = changement(c, true);
  }
  return { echu, janvier, juillet };
}

/* Dates de réception LAMal des prochaines années (aujourd'hui compris), avancées au jour ouvrable comme dans le calculateur
   (cand, ouvrable) : `janvier` = changement au 1er janvier (30 novembre, art. 7, al. 2, LAMal), `juillet` = changement au
   1er juillet (31 mars, art. 7, al. 1, LAMal). Les rappels d'agenda en sont tirés, année par année, au lieu d'une
   répétition annuelle à date fixe qui tomberait parfois un samedi. */
export const ANNEES_RAPPELS = 5;
export function echeancesLamal(todayIn: Date, quoi: "janvier" | "juillet", annees = ANNEES_RAPPELS): Date[] {
  const today = d0(todayIn);
  const out: Date[] = [];
  for (let Y = today.getFullYear(); out.length < annees; Y++) {
    const c = quoi === "janvier" ? cand(new Date(Y, 11, 31), new Date(Y, 10, 30)) : cand(new Date(Y, 5, 30), new Date(Y, 2, 31));
    if (c.dl >= today) out.push(c.dl);
  }
  return out;
}

/* Prochaine occurrence (aujourd'hui compris) d'une date annuelle : mois de 0 à 11. */
export function prochaineDate(todayIn: Date, mois: number, jour: number): Date {
  const today = d0(todayIn);
  const d = new Date(today.getFullYear(), mois, jour);
  return d >= today ? d : new Date(today.getFullYear() + 1, mois, jour);
}
