// node tests/html-faits.test.mts : faits affichés dans le HTML généré (site/out), après `npm run build`.
//  A. Couverture : les libellés de couverture du comparateur et des cartes d'outils sont ceux que src/lib/couverture.ts
//     compte dans les données, et la liste JSON-LD des primes repères a autant d'éléments que de blocs affichés.
//  B. Délais : aucune page indexable (hors articles d'actualité, datés) ne donne une date déjà passée (jour du test, à
//     Zurich) comme limite à respecter, ni dans le texte visible, ni dans la description, ni dans le JSON-LD. Une phrase
//     qui dit le délai passé (« a expiré », « passed ») est admise.
//  C. Réponses citables seules : la réserve essentielle figure dans la réponse JSON-LD elle-même (acceptedAnswer), et
//     l'exemple chiffré du foyer frontalier donne la composition du foyer à côté de la fourchette.
//  E. Fraîcheur des taux 3a : la page des taux affiche la date du dernier relevé de l'historique (relevé du lundi, même
//     sans changement) et la reprend dans le Dataset (dateModified, fin de temporalCoverage) ; dateModified de la page et
//     du Dataset ≥ lecture de frais la plus récente ; aucune date de frais affichée seule quand des comptes ont été lus à une
//     autre date ; dateModified du Dataset = max(dernier relevé, lecture de frais), temporalCoverage = premier/ce max ;
//     tout résumé qui donne la date du relevé (accueil, outils, page, llms.txt) nomme chaque compte repris d'un relevé
//     antérieur, avec sa date de lecture.
//  F. Confidentialité : sur les pages des outils dont une demande de rappel reprend une partie du profil (et sur l'accueil,
//     la page des outils, les guides qui les présentent, llms.txt), toute phrase qui dit que les saisies ne nous parviennent
//     pas dit aussi, dans la même phrase ou la suivante, ce que transmet une demande de rappel (l'exception doit nommer le
//     rappel) ; les deux pages de confidentialité ont au moins une telle phrase reconnue.
//  G. Subsides : Genève, une phrase qui dit que le subside ne dépend pas de la prime dit aussi qu'il est plafonné à la prime
//     effective ; Fribourg, le résumé des limites donne la limite propre à la personne seule avec enfant (données).
//  H. Frontaliers : la réserve sur les chiffres français provisoires figure avant le premier champ du simulateur et dans la
//     ligne du simulateur de llms.txt, avec le taux, l'abattement et la date de vérification du moteur ; aucune phrase ne dit que le choix engage
//     tout le foyer sans dire qu'il vaut pour la famille à charge (un conjoint frontalier a son propre droit d'option).
//  I. 3e pilier : le plafond sans caisse de pension (36 864 CHF en 2027) n'apparaît jamais sans sa condition de 20 % du
//     revenu (descriptions, réponses JSON-LD, résumés de llms.txt) ; la carte « Économie d'impôt 3a » de l'accueil donne le
//     plafond de l'année fiscale des barèmes du calculateur, avec cette année.
//  J. Comparateur : la réponse « jusqu'à quand résilier » (visible et JSON-LD) est celle que calcule lib/delais-textes.ts
//     pour le jour du test, avec ses dates et la condition du 1er juillet ; le premier champ du comparateur précède la
//     phrase de confidentialité et le partage ; la ligne de source lie la page de priminfo.admin.ch (pas seulement un fichier).
//  K. Sources à côté des chiffres : l'exemple chiffré du foyer frontalier cite le fichier Prämien_EU de l'OFSP à la date des
//     données ; l'accueil lie priminfo.admin.ch, et l'encadré saisonnier la source de son état (LAMal art. 7, AFC circ. 18a).
//  L. Nombres : aucune page française n'écrit un montant avec une virgule de milliers (« 7,373 CHF »).
//  M. Droit d'option : toute réponse autonome sur le délai de 3 mois pour choisir LAMal ou assurance française dit à qui il
//     s'applique (ressortissants suisses et de l'UE, sans y ranger l'AELE ni le Royaume-Uni), et aucune phrase ne range
//     l'AELE ou le Royaume-Uni avec l'assurance « sur demande » des États tiers (exclusion hors UE/AELE/Royaume-Uni nommée) ;
//     les réponses JSON-LD réservent le délai et l'affiliation d'office genevoise aux titulaires du droit d'option.
//  N. Dates : dateModified (JSON-LD), lastmod (sitemap) et « Mis à jour le » concordent ; une page qui dit un délai expiré
//     n'est pas datée d'avant le lendemain de ce délai.
//  O. Formulations exactes : seuil LPP « au-delà de » (art. 2 LPP : salaire supérieur), fourchette de primes dite comme une
//     fourchette, subside « tant que la prime reste supérieure », liste de primes repères nommée par région, compte 3a dont
//     le tarif n'a pas été lu jamais présenté comme « grille tarifaire, lue », rappel réservé aux personnes qui habitent en
//     Suisse dans le Service JSON-LD et llms.txt, exemples de saisie précédés de « ex. / e.g. ».
//  D. Graphe des rubriques : chaque rubrique de la navigation (HUBS, src/lib/nav.ts) lie toutes ses pages filles
//     indexables (un niveau sous son adresse), et chaque fille lie sa rubrique, en français et en anglais.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import * as C from '../src/lib/couverture.ts';
import { CONDITION_JUILLET, aujourdhuiZurich, calendrierLamal } from '../src/lib/engines/delais.ts';
import assert from "node:assert/strict";
import { ids, lignes, chemins, fichier, csv } from "../src/lib/observatoire.ts";
import { complements } from "../src/lib/exports-observatoire.ts";
import { table } from "../src/lib/engines/communes-3a.ts";
import { CANTONS } from "../src/lib/engines/impot3a.ts";
import { nombre } from "../src/lib/nombres.ts";
import { HUBS, OUTILS, OUTILS_EN, filleDe, SLUG_CANTON_3A, PAGES_DONNEES, PAGES_DONNEES_EN } from '../src/lib/nav.ts';
import { textesDelais } from '../src/lib/delais-textes.ts';
import { dateTexte } from '../src/lib/dates.ts';
import { PASS, TAUX, PROVISOIRE, PROVISOIRE_VERIFIE_LE } from '../src/lib/engines/frontaliers.ts';
import { calculerSaison, SOURCE_SAISON } from '../src/components/site/saison.ts';

const OUT = process.env.HTML_OUT ?? join(import.meta.dirname, '..', 'out');
if (!existsSync(join(OUT, 'index.html'))) { console.log(`ÉCHEC : ${OUT}/index.html absent, lancer npm run build d'abord`); process.exit(1); }

const echecs = new Map<string, string[]>();
const ko = (regle: string, page: string, msg: string) => { if (!echecs.has(regle)) echecs.set(regle, []); echecs.get(regle)!.push(`${page} : ${msg}`); };
const RA = 'A. couverture', RB = 'B. délais passés', RC = 'C. réponses citables', RD = 'D. rubriques et filles';
const RE = 'E. fraîcheur des taux 3a', RF = 'F. confidentialité et rappel', RG = 'G. subsides', RH = 'H. frontaliers', RI = 'I. plafonds 3a', RJ = 'J. comparateur', RK = 'K. sources des chiffres', RL = 'L. nombres en français', RM = 'M. droit d’option', RN = 'N. dates de modification', RO = 'O. formulations exactes';
const REGLES = [RA, RB, RC, RD, RE, RF, RG, RH, RI, RJ, RK, RL, RM, RN, RO];

function* fichiers(dir: string): Generator<string> {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== '_next') yield* fichiers(p); }
    else if (e.name.endsWith('.html')) yield p;
  }
}
const urlDe = (f: string) => { const r = relative(OUT, f).split('\\').join('/'); return '/' + (r === 'index.html' ? '' : r.endsWith('/index.html') ? r.slice(0, -10) : r); };
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e.toLowerCase()] ?? m);
const norm = (s: string) => s.replace(/[\u00a0\u202f\u2009\s]+/g, ' ').trim();
const texte = (html: string) => norm(decode(html.replace(/<!--[\s\S]*?-->/g, '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ')));

type Noeud = Record<string, unknown>;
type Page = { titre: string; url: string; body: string; texte: string; description: string; noindex: boolean; ld: unknown[]; hrefs: Set<string> };
const pages = new Map<string, Page>();
for (const f of fichiers(OUT)) {
  const html = readFileSync(f, 'utf8');
  if (!/<head[\s>]/.test(html)) continue;
  const fH = html.indexOf('</head>');
  const head = html.slice(0, fH), apres = html.slice(fH);
  const body = apres.slice(apres.search(/<body[\s>]/)).replace(/<(script|style|template|noscript)\b[\s\S]*?<\/\1>/gi, '');
  const ld: unknown[] = [];
  for (const m of html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) { try { ld.push(JSON.parse(m[1])); } catch { /* html.test.mts le signale */ } }
  const hrefs = new Set([...body.matchAll(/<a\b[^>]*\bhref="([^"#?]*)[^"]*"/gi)].map((m) => decode(m[1])));
  const description = decode(/<meta\b[^>]*name="description"[^>]*content="([^"]*)"/i.exec(head)?.[1] ?? '');
  const titre = texte(/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1] ?? '');
  pages.set(urlDe(f), { titre, url: urlDe(f), body, texte: texte(body), description, noindex: /<meta\b[^>]*name="robots"[^>]*noindex/i.test(head), ld, hrefs });
}
const page = (url: string) => { const p = pages.get(url); if (!p) ko('page', url, 'absente de out/'); return p; };
function parcourir(v: unknown, f: (n: Noeud) => void) {
  if (Array.isArray(v)) v.forEach((x) => parcourir(x, f));
  else if (v && typeof v === 'object') { f(v as Noeud); Object.values(v).forEach((x) => parcourir(x, f)); }
}

/* ---------- A. Couverture ---------- */
for (const [url, l] of [['/assurance-maladie/comparateur/', 'fr'], ['/en/health-insurance/compare/', 'en']] as const) {
  const p = page(url); if (!p) continue;
  if (!p.texte.includes(C.libelleReperes(l))) ko(RA, url, `libellé du dépliant attendu : « ${C.libelleReperes(l)} »`);
  if (/\b26 cantons\b|\ball 26\b/i.test(p.texte)) ko(RA, url, 'annonce 26 cantons alors que les données en couvrent ' + C.CODES_PRIMES.length);
  const blocs = (p.body.match(/class="reperes-grille"[\s\S]*?<\/section>/)?.[0].match(/<h3\b/g) ?? []).length;
  if (blocs !== C.CODES_PRIMES.length) ko(RA, url, `${blocs} blocs de primes repères affichés, ${C.CODES_PRIMES.length} entrées dans les données`);
  let liste = -1;
  parcourir(p.ld, (n) => { if (n['@type'] === 'ItemList' && String(n['@id'] ?? '').endsWith('#liste')) liste = [n.itemListElement].flat().length; });
  if (liste !== C.CODES_PRIMES.length) ko(RA, url, `ItemList des primes repères : ${liste} éléments, ${C.CODES_PRIMES.length} attendus`);
}
for (const [url, l] of [['/assurance-maladie/', 'fr'], ['/en/health-insurance/', 'en']] as const) {
  const p = page(url); if (!p) continue;
  if (!p.texte.includes(C.libelleSubsides(l))) ko(RA, url, `carte des subsides : « ${C.libelleSubsides(l)} » attendu`);
}

/* ---------- B. Délais passés ---------- */
const AUJ = aujourdhuiZurich();
const MOIS: Record<string, number> = {};
['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'].forEach((m, i) => (MOIS[m] = i));
['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'].forEach((m, i) => (MOIS[m] = i));
const RE_DATE = new RegExp(`\\b(1er|\\d{1,2}) (${Object.keys(MOIS).join('|')}) (20\\d\\d)\\b`, 'gi');
const LIMITE = /au plus tard|avant le|doit (?:être reçue|parvenir|recevoir)|doivent être reçu|must (?:be received|receive|reach)|at the latest|\bdeadline is\b/i;
const PASSE = /expir|est passé|sont passés|passed|was the deadline|n’est plus possible|no longer possible/i;
const chaines = (v: unknown, acc: string[] = []): string[] => {
  if (typeof v === 'string') acc.push(v);
  else if (Array.isArray(v)) v.forEach((x) => chaines(x, acc));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => chaines(x, acc));
  return acc;
};
let phrasesDatees = 0;
/* Jeton de délai non remplacé (src/lib/content/pages.ts) : jamais dans une page ni dans llms.txt. */
for (const p of pages.values()) if (/\{\{[A-Z_]+\}\}/.test(p.texte + p.description + JSON.stringify(p.ld))) ko(RB, p.url, 'jeton {{…}} non remplacé');
for (const nom of ['llms.txt', 'llms-full.txt']) { const f = join(OUT, nom); if (existsSync(f) && /\{\{[A-Z_]+\}\}/.test(readFileSync(f, 'utf8'))) ko(RB, '/' + nom, 'jeton {{…}} non remplacé'); }
for (const p of pages.values()) {
  if (p.noindex || /^\/(en\/news|actualites)\//.test(p.url)) continue;
  const sources = [p.texte, p.description, ...chaines(p.ld).map((x) => norm(decode(x.replace(/<[^>]+>/g, ' '))))];
  const vues = new Set<string>();
  for (const src of sources) for (const phrase of src.split(/(?<=[.!?])\s+/)) {
    for (const m of phrase.matchAll(RE_DATE)) {
      const d = new Date(Number(m[3]), MOIS[m[2].toLowerCase()], m[1] === '1er' ? 1 : Number(m[1]));
      if (d >= AUJ) continue;
      phrasesDatees++;
      if (LIMITE.test(phrase) && !PASSE.test(phrase) && !vues.has(phrase)) {
        vues.add(phrase);
        ko(RB, p.url, `${m[0]} est passé mais présenté comme une limite : « ${phrase.slice(0, 160)} »`);
      }
    }
  }
}

/* ---------- C. Réponses citables seules ---------- */
const reponses = (p: Page) => {
  const r: { q: string; a: string }[] = [];
  parcourir(p.ld, (n) => { if (n['@type'] === 'Question') r.push({ q: norm(String(n.name ?? '')), a: norm(String((n.acceptedAnswer as Noeud)?.text ?? '')) }); });
  return r;
};
const RESERVES: [string, RegExp, RegExp[]][] = [
  ['/simulateur-frontalier/', /Urssaf calcule/, [/8 %/, /provisoires/, new RegExp(dateTexte(new Date(PROVISOIRE_VERIFIE_LE + 'T00:00'), 'fr')), /18 novembre 2026/]],
  ['/en/cross-border-calculator/', /Urssaf calculate/, [/8%/, /provisional/, new RegExp(dateTexte(new Date(PROVISOIRE_VERIFIE_LE + 'T00:00'), 'en')), /18 November 2026/]],
  ['/3e-pilier/', /rattraper/, [/10 années/, /depuis 2025/]],
  ['/en/pillar-3a/', /make up for years/, [/10 years/, /from 2025/]],
];
for (const [url, q, exig] of RESERVES) {
  const p = page(url); if (!p) continue;
  const r = reponses(p).filter((x) => q.test(x.q));
  if (r.length !== 1) { ko(RC, url, `question ${q} : ${r.length} réponse(s) JSON-LD`); continue; }
  for (const e of exig) if (!e.test(r[0].a)) ko(RC, url, `réponse « ${r[0].q} » sans ${e}`);
}
const FOYER: [string, RegExp, RegExp[]][] = [
  ['/', /6 452 à 26 857/, [/vivant en France/, /sans couverture accidents/, /conjoint sans activité/, /9 et 12 ans/]],
  ['/en/', /6,452 to 26,857/, [/living in France/, /without accident cover/, /spouse not working/, /aged 9 and 12/]],
  ['/frontaliers/', /6 452 et 26 857/, [/vivant en France/, /sans couverture accidents/, /conjoint sans activité/, /9 et 12 ans/]],
  ['/en/cross-border-workers/', /6,452 and CHF 26,857/, [/living in France/, /without accident cover/, /no paid work/, /aged 9 and 12/]],
];
for (const [url, fourchette, exig] of FOYER) {
  const p = page(url); if (!p) continue;
  const m = fourchette.exec(p.texte);
  if (!m) { ko(RC, url, `fourchette ${fourchette} absente`); continue; }
  const autour = p.texte.slice(Math.max(0, m.index - 300), m.index + 400);
  for (const e of exig) if (!e.test(autour)) ko(RC, url, `exemple du foyer sans ${e} à côté de la fourchette`);
}

/* ---------- D. Rubriques et pages filles ---------- */
let liensRubriques = 0;
for (const hub of [...HUBS.fr, ...HUBS.en]) {
  const h = pages.get(hub);
  if (!h || h.noindex) continue;
  for (const f of pages.values()) {
    if (f.noindex || !filleDe(hub, f.url)) continue;
    liensRubriques++;
    if (!h.hrefs.has(f.url)) ko(RD, hub, `ne lie pas sa page fille ${f.url}`);
    if (!f.hrefs.has(hub)) ko(RD, f.url, `ne lie pas sa rubrique ${hub}`);
  }
}
if (liensRubriques < 10) ko(RD, '-', `${liensRubriques} pages filles trouvées : contrôle vide ?`);

/* ---------- E. Fraîcheur des taux 3a ---------- */
{
  const lireJson = (f: string) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
  const H3 = lireJson('../src/data/taux-3a-historique.json');
  const FR3 = lireJson('../src/data/frais-3a.json');
  const tri = [...H3.releves].sort((a: { date: string }, b: { date: string }) => a.date.localeCompare(b.date));
  const dernier: string = tri[tri.length - 1].date, premier: string = tri[0].date;
  /* Comptes repris : taux non relu au dernier relevé (lu_le antérieur), à signaler partout où la date du relevé est donnée. */
  const repris = (tri[tri.length - 1].comptes as { id: string; banque: string; lu_le?: string | null }[]).filter((c) => c.lu_le && c.lu_le < dernier);
  const fraisMax: string = [FR3.verifie_le, ...Object.values(FR3.comptes).map((f) => (f as { lu_le: string }).lu_le), ...(FR3.titres as { lu_le: string }[]).map((t) => t.lu_le)].sort().pop()!;
  const dch = (iso: string) => iso.split('-').reverse().join('.');
  /* Solutions en titres : la légende donne leurs propres dates de lecture (jamais la date commune des comptes). */
  {
    const dt = (FR3.titres as { lu_le: string }[]).map((t) => t.lu_le).sort();
    const [t1, t2] = [dt[0], dt[dt.length - 1]];
    const attendus: [string, string][] = [['/3e-pilier/taux-3a/', t1 === t2 ? `relevés le ${dch(t1)} sur les pages des fournisseurs` : `relevés entre le ${dch(t1)} et le ${dch(t2)} sur les pages des fournisseurs`],
      ['/en/pillar-3a/interest-rates/', t1 === t2 ? `read on the providers’ pages on ${dch(t1)}` : `read on the providers’ pages between ${dch(t1)} and ${dch(t2)}`]];
    for (const [url, phrase] of attendus) { const p = pages.get(url); if (p && !p.texte.includes(phrase)) ko(RE, url, `légende des titres sans leurs dates de lecture (« ${phrase} »)`); }
  }
  for (const url of ['/3e-pilier/taux-3a/', '/en/pillar-3a/interest-rates/']) {
    const p = pages.get(url); if (!p) { ko(RE, url, 'page absente de out/'); continue; }
    if (!p.texte.includes(dch(dernier))) ko(RE, url, `date du dernier relevé (${dch(dernier)}) absente du texte`);
    const taux = (tri[tri.length - 1].comptes as { taux: number }[]).map(c => c.taux).sort((a, b) => a - b);
    const milieu = Math.floor(taux.length / 2);
    const mediane = taux.length % 2 ? taux[milieu] : (taux[milieu - 1] + taux[milieu]) / 2;
    const effectif = taux.filter(t => t <= mediane).length;
    const repartition = url.startsWith('/en/')
      ? `${effectif} of the ${taux.length} accounts pay ${mediane.toFixed(2)}% or less`
      : `${effectif} des ${taux.length} comptes rapportent ${mediane.toFixed(2).replace('.', ',')} % ou moins`;
    if (!reponses(p).some(r => r.a.includes(repartition))) ko(RE, url, `FAQ sans le décompte à la médiane « ${repartition} »`);
    const en = url.startsWith('/en/');
    const hub = en ? '/en/tools/' : '/outils/';
    const bas = taux.filter(t => t < mediane).length, haut = taux.filter(t => t > mediane).length;
    const egaux = taux.length - bas - haut;
    const detail = en
      ? `${bas} accounts pay less, ${egaux} pay the median and ${haut} pay more`
      : `${bas} comptes rapportent moins, ${egaux} autant et ${haut} plus`;
    if (!pages.get(hub)?.texte.includes(detail)) ko(RE, hub, `répartition des taux 3a attendue « ${detail} »`);
    let ds: Noeud | null = null, wp: Noeud | null = null;
    parcourir(p.ld, (n) => { if (n['@type'] === 'Dataset') ds = n; if (n['@type'] === 'WebPage') wp = n; });
    if (!ds) { ko(RE, url, 'Dataset absent'); continue; }
    const d = ds as Noeud;
    const attendu = dernier > fraisMax ? dernier : fraisMax;
    if (d.dateModified !== attendu) ko(RE, url, `Dataset dateModified ${d.dateModified}, attendu ${attendu} (max du dernier relevé ${dernier} et de la lecture de frais ${fraisMax})`);
    if (d.temporalCoverage !== `${premier}/${attendu}`) ko(RE, url, `temporalCoverage ${d.temporalCoverage}, attendu ${premier}/${attendu}`);
    const wpMod = wp ? String((wp as Noeud).dateModified ?? '') : '';
    if (!/^\d{4}-\d\d-\d\d/.test(wpMod) || wpMod.slice(0, 10) < attendu) ko(RE, url, `WebPage dateModified « ${wpMod} » absente ou < ${attendu}`);
    const autres = Object.values(FR3.comptes).some((f) => (f as { lu_le: string }).lu_le !== FR3.verifie_le);
    if (autres) for (const m of p.texte.matchAll(/(?:[Ff]rais|[Ff]ees)[^.]{0,80}?(?:lu(?:es|s)?|read) (?:le|on) (\d\d\.\d\d\.\d{4})(?! \()/g))
      if (m[1] === dch(FR3.verifie_le) && !/titres|securities/.test(m[0])) ko(RE, url, `date de frais affichée seule alors que des comptes ont été lus à une autre date : « ${m[0]} »`);
  }
  /* Résumés qui donnent la date du relevé : chaque compte repris y figure avec la date de sa dernière lecture. */
  const resumes: [string, string][] = ['/', '/en/', '/outils/', '/en/tools/', '/3e-pilier/', '/en/pillar-3a/', '/3e-pilier/taux-3a/', '/en/pillar-3a/interest-rates/'].map((u) => [u, pages.get(u)?.texte ?? '']);
  const llms3 = existsSync(join(OUT, 'llms.txt')) ? readFileSync(join(OUT, 'llms.txt'), 'utf8').split('\n').filter((x) => /taux-3a\/\)|interest-rates\/\)|^Dates|^Data dates/.test(x) && !/libre-passage|vested/.test(x)) : [];
  if (llms3.length < 2) ko(RE, '/llms.txt', `${llms3.length} ligne(s) de taux 3a lues : contrôle vide ?`);
  for (const x of llms3) resumes.push(['/llms.txt', x]);
  for (const [url, txt] of resumes) {
    if (!txt.includes(dch(dernier))) {
      if (url === '/3e-pilier/' || url === '/en/pillar-3a/') ko(RE, url, 'dernier relevé absent du guide');
      continue;
    }
    for (const c of repris) if (!txt.includes(c.banque) || !txt.includes(dch(c.lu_le!))) ko(RE, url, `date du relevé ${dch(dernier)} sans le taux repris de ${c.banque} (lu le ${dch(c.lu_le!)})`);
  }
}

/* ---------- F. Confidentialité et demande de rappel ---------- */
{
  const DENI = /ne nous parvien|ne les re[çc]oivent pas|ne recevons (?:ni|pas|rien|aucun)|ne (?:nous )?(?:est|sont) pas (?:envoy|transmis)|n['’]est envoy|aucune donnée saisie|do(?:es)? not reach us|never reach us|not sent to (?:us|our)|we receive (?:neither|none|nothing)|we do not receive|servers do not receive|nos serveurs ne (?:le |la |les )?reçoivent/i;
  /* L'exception nomme la demande de rappel : un « sauf si vous imprimez » ou « unless you print » ne suffit pas. */
  const EXCEPTION = /rappel|call[- ]?back/i;
  const URLS = ['/', '/en/', '/outils/', '/en/tools/', '/assurance-maladie/comparateur/', '/en/health-insurance/compare/', '/simulateur-frontalier/',
    '/en/cross-border-calculator/', '/frontaliers/', '/en/cross-border-workers/', '/methodologie/', '/en/methodology/', '/confidentialite/', '/en/privacy/'];
  const sources: [string, string][] = URLS.map((u) => [u, pages.get(u)?.texte ?? '']);
  for (const nom of ['llms.txt', 'llms-full.txt']) { const f = join(OUT, nom); if (existsSync(f)) sources.push(['/' + nom, readFileSync(f, 'utf8')]); }
  let vues = 0;
  const parUrl = new Map<string, number>();
  for (const [url, txt] of sources) {
    if (!txt) { ko(RF, url, 'page absente de out/'); continue; }
    const phrases = txt.split(/(?<=[.!?])\s+/);
    phrases.forEach((ph, i) => {
      if (!DENI.test(ph)) return;
      vues++; parUrl.set(url, (parUrl.get(url) ?? 0) + 1);
      if (!EXCEPTION.test(ph) && !EXCEPTION.test(phrases[i + 1] ?? '')) ko(RF, url, `promesse sans la demande de rappel : « ${ph.slice(0, 160)} »`);
    });
  }
  if (vues < 8) ko(RF, '-', `${vues} phrases de confidentialité lues : contrôle vide ?`);
  for (const u of ['/confidentialite/', '/en/privacy/']) if (!parUrl.get(u)) ko(RF, u, 'aucune phrase sur ce qui reste dans le navigateur : formulation non reconnue ?');
}

/* ---------- G. Subsides ---------- */
{
  const SUB = JSON.parse(readFileSync(new URL('../src/data/subsides-2027.json', import.meta.url), 'utf8'));
  const L = SUB.cantons.FR.tables.limites;
  const mille = (x: number, l: 'fr' | 'en') => String(x).replace(/\B(?=(\d{3})+$)/g, l === 'fr' ? ' ' : ',');
  for (const [url, l] of [['/assurance-maladie/subsides/', 'fr'], ['/en/health-insurance/premium-subsidies/', 'en']] as const) {
    const p = pages.get(url); if (!p) { ko(RG, url, 'page absente de out/'); continue; }
    const textes = [p.texte, ...chaines(p.ld).map((x) => norm(decode(x.replace(/<[^>]+>/g, ' '))))];
    for (const t of textes) for (const ph of t.split(/(?<=[.!?])\s+/))
      if (/ne dépend que|pas de la prime|depends only|not on the premium/i.test(ph) && !/plafonn|capped/i.test(ph)) ko(RG, url, `subside indépendant de la prime sans le plafond : « ${ph.slice(0, 160)} »`);
    const fr = p.texte.match(l === 'fr' ? /À Fribourg, [^]*?(?=\. [A-Z])/ : /In Fribourg, [^]*?(?=\. [A-Z])/)?.[0] ?? '';
    if (!fr.includes(mille(L.seul_avec_enfant, l))) ko(RG, url, `résumé de Fribourg sans la limite de la personne seule avec enfant (${L.seul_avec_enfant})`);
  }
}

/* ---------- H. Frontaliers ---------- */
{
  /* Valeurs attendues, tirées du moteur : taux, abattement (25 % du PASS), date de vérification, en toutes lettres. */
  const AN = 2027;
  const verif = new Date(`${PROVISOIRE_VERIFIE_LE}T00:00`);
  const tx = Math.round(TAUX[AN] * 1000) / 10, ab = Math.round(0.25 * PASS[AN]);
  const ATT = {
    fr: [`taux de ${tx} % et l’abattement de ${String(ab).replace(/\B(?=(\d{3})+$)/g, ' ')} €`, `provisoires au ${dateTexte(verif, 'fr')}`],
    en: [`${tx}% rate and the €${String(ab).replace(/\B(?=(\d{3})+$)/g, ',')} allowance`, `provisional as of ${dateTexte(verif, 'en')}`],
  };
  const prov = (PROVISOIRE[AN] ?? []).length > 0;
  for (const [url, l] of [['/methodologie/', 'fr'], ['/en/methodology/', 'en']] as const) {
    const p = page(url); if (!p) continue;
    if (!p.hrefs.has('https://www.legifrance.gouv.fr/jorf/article_jo/JORFARTI000055159299')) ko(RH, url, 'arrêté du 18 novembre 2026 absent');
    const plafond = String(PASS[AN]).replace(/\B(?=(\d{3})+$)/g, l === 'fr' ? ' ' : ',');
    const limites = l === 'fr'
      ? [`${plafond} € par an (PASS)`, 'La cotisation reste une estimation', `taux de ${tx} %`, 'abattement de 25 % du PASS']
      : [`€${plafond} per year (PASS)`, 'The contribution remains an estimate', `${tx}% rate`, 'allowance of 25% of the PASS'];
    for (const phrase of prov ? limites : limites.slice(0, 1)) if (!p.texte.includes(phrase)) ko(RH, url, `méthodologie sans « ${phrase} »`);
  }
  for (const [url, l] of [['/simulateur-frontalier/', 'fr'], ['/en/cross-border-calculator/', 'en']] as const) {
    const p = pages.get(url); if (!p) { ko(RH, url, 'page absente de out/'); continue; }
    const avant = texte(p.body.slice(0, Math.max(0, p.body.search(/<input\b/i))));
    if (prov) for (const a of ATT[l]) if (!avant.includes(a)) ko(RH, url, `réserve provisoire avant le premier champ : « ${a} » attendu (moteur)`);

    /* L’attribution aux deux organismes est exacte. Elle ne rend pas définitifs les paramètres français de 2027. */
    const source = l === 'fr' ? 'chiffres officiels de l’Urssaf et de l’OFSP' : 'official Urssaf and FOPH figures';
    const intro = l === 'fr' ? source : 'official figures from Urssaf and the FOPH';
    if (!avant.includes(intro) || !p.description.includes(source)) ko(RH, url, 'sources officielles absentes de l’introduction ou de la description');
    let descriptionLd: unknown;
    parcourir(p.ld, (n) => { if (n['@type'] === 'WebPage') descriptionLd = n.description; });
    if (descriptionLd !== p.description) ko(RH, url, 'description WebPage différente de la métadescription');
    const tout = [p.texte.replace(intro, ''), p.description.replace(source, ''), ...chaines(p.ld).filter((s) => s !== p.description)].join(' \n ');
    const m = /chiffres officiels|official (?:\w+ )?figures|official (?:Urssaf|2027)/i.exec(tout);
    if (m) ko(RH, url, `« ${m[0]} » alors que des chiffres français sont provisoires`);
    if (prov && !(l === 'fr' ? /provisoires/ : /provisional/).test(p.description)) ko(RH, url, 'description sans le statut provisoire des chiffres français');
  }
  const llms = existsSync(join(OUT, 'llms.txt')) ? readFileSync(join(OUT, 'llms.txt'), 'utf8') : '';
  const ligne = llms.split('\n').find((x) => x.includes('/simulateur-frontalier/)')) ?? '';
  if (prov) for (const a of ATT.fr) if (!norm(ligne).includes(a)) ko(RH, '/llms.txt', `ligne du simulateur : « ${a} » attendu (moteur)`);
  const TOUT = /engage tout (?:le|votre) foyer|vaut pour votre foyer|binds (?:the|your) whole household|covers your household/i;
  const NUANCE = /à charge|dependent|propre droit|own option/i;
  const sources: [string, string][] = [...pages.values()].filter((p) => !p.noindex).map((p) => [p.url, [p.texte, p.description, ...chaines(p.ld)].join(' \n ')]);
  for (const nom of ['llms.txt', 'llms-full.txt']) { const f = join(OUT, nom); if (existsSync(f)) sources.push(['/' + nom, readFileSync(f, 'utf8')]); }
  for (const [url, txt] of sources) for (const ph of txt.split(/(?<=[.!?])\s+/)) if (TOUT.test(ph) && !NUANCE.test(ph)) ko(RH, url, `règle du foyer généralisée : « ${ph.slice(0, 160)} »`);
}

/* ---------- I. Plafonds 3a ---------- */
{
  const IMP = JSON.parse(readFileSync(new URL('../src/data/impots-2026.json', import.meta.url), 'utf8'));
  const sansLpp = Object.values(IMP.plafonds3a).map((x) => (x as { sansLPP: number }).sansLPP);
  const RE_MAX = new RegExp(sansLpp.map((x) => String(x).replace(/(\d+)(\d{3})$/, '$1[\\s\\u00a0\\u202f,’\']?$2')).join('|'));
  const resumes: [string, string][] = [];
  for (const p of pages.values()) {
    if (p.noindex) continue;
    resumes.push([p.url, p.description]);
    parcourir(p.ld, (n) => { if (n['@type'] === 'Answer') resumes.push([p.url, norm(decode(String(n.text ?? '').replace(/<[^>]+>/g, ' ')))]); });
  }
  for (const nom of ['llms.txt', 'llms-full.txt']) { const f = join(OUT, nom); if (existsSync(f)) for (const x of readFileSync(f, 'utf8').split('\n')) if (/^- \[/.test(x)) resumes.push(['/' + nom, x.replace(/^- \[[^\]]*\]\([^)]*\)/, '')]); }
  for (const [url, txt] of resumes) for (const ph of txt.split(/(?<=[.!?])\s+/)) if (RE_MAX.test(ph) && !/20[\s\u00a0\u202f]?%/.test(ph)) ko(RI, url, `plafond sans caisse de pension sans la condition de 20 % : « ${ph.slice(0, 160)} »`);
  const an = String(IMP.annee), pl = IMP.plafonds3a[an].avecLPP;
  for (const [url, l] of [['/', 'fr'], ['/en/', 'en']] as const) {
    const p = pages.get(url); if (!p) continue;
    const i = p.texte.indexOf(l === 'fr' ? 'Économie d’impôt 3a en Suisse romande' : 'Pillar 3a tax savings in French-speaking Switzerland');
    const carte = i < 0 ? '' : p.texte.slice(Math.max(0, i - 250), i);
    const montant = l === 'fr' ? String(pl).replace(/(\d)(\d{3})$/, '$1 $2') : String(pl).replace(/(\d)(\d{3})$/, '$1,$2');
    if (!carte.includes(montant) || !carte.includes(an)) ko(RI, url, `carte « Économie d’impôt 3a » : plafond ${montant} de l’année fiscale ${an} attendu`);
  }
}

/* ---------- J. Comparateur ---------- */
{
  const cal = calendrierLamal(AUJ);
  const julAvant = cal.juillet.debut < cal.janvier.debut;
  for (const [url, l] of [['/assurance-maladie/comparateur/', 'fr'], ['/en/health-insurance/compare/', 'en']] as const) {
    const p = pages.get(url); if (!p) { ko(RJ, url, 'page absente de out/'); continue; }
    const r = reponses(p).filter((x) => /résilier|cancel/i.test(x.q));
    /* La réponse reprend mot pour mot celle que calcule lib/delais-textes.ts pour le jour du test (dates de changement et
       de réception comprises), dans le JSON-LD et dans le texte visible. */
    const calc = norm(textesDelais(AUJ, l).faq.a.replace(/\*\*/g, ''));
    const dates = [dateTexte(cal.janvier.debut, l), dateTexte(cal.janvier.dl, l), ...(julAvant ? [dateTexte(cal.juillet.debut, l), dateTexte(cal.juillet.dl, l)] : [])];
    if (r.length !== 1) { ko(RJ, url, `${r.length} réponse(s) sur la résiliation`); }
    else {
      if (!r[0].a.includes(calc)) ko(RJ, url, 'réponse JSON-LD sur la résiliation différente du calcul des délais');
      for (const d of dates) if (!r[0].a.includes(d)) ko(RJ, url, `réponse JSON-LD sans la date ${d}`);
      if (julAvant && !r[0].a.toLowerCase().includes(CONDITION_JUILLET[l].avec.toLowerCase())) ko(RJ, url, 'réponse sur la résiliation sans le changement au 1er juillet et sa condition');
    }
    if (!p.texte.includes(calc)) ko(RJ, url, 'réponse visible sur la résiliation différente du calcul des délais');
    const champ = p.body.search(/<input\b/i), prive = p.body.search(/class="prive"/), partage = p.body.search(/class="partage"/);
    if (champ < 0 || (prive >= 0 && prive < champ) || (partage >= 0 && partage < champ)) ko(RJ, url, 'le premier champ ne précède pas la confidentialité et le partage');
    /* Source des primes : un lien vers une page de priminfo.admin.ch (pas seulement un fichier téléchargé), dans la ligne de source. */
    const src = [...p.body.matchAll(/<p class="src"[^>]*>([\s\S]*?)<\/p>/g)].map((m) => m[1]).join(' ');
    const pagesPrim = [...src.matchAll(/href="(https:\/\/www\.priminfo\.admin\.ch\/[^"]*)"/g)].map((m) => m[1]).filter((h) => !/\/downloads\/|\.xlsx$/.test(h));
    const ATT_PRIM = l === 'fr' ? 'https://www.priminfo.admin.ch/fr/praemien' : 'https://www.priminfo.admin.ch/';
    if (!pagesPrim.includes(ATT_PRIM)) ko(RJ, url, `ligne de source sans le lien vers ${ATT_PRIM}`);
  }
}

/* ---------- K. Sources des chiffres ---------- */
const UE = JSON.parse(readFileSync(new URL('../src/data/primes-eu-fr-2027.json', import.meta.url), 'utf8'));
const MU = /mise à jour du (\d\d)\.(\d\d)\.(\d{4})/.exec(UE.source);
const DATE_UE = MU ? `${MU[3]}-${MU[2]}-${MU[1]}` : '';
if (!DATE_UE) ko(RK, '-', 'date de mise à jour absente de primes-eu-fr-2027.json');
for (const [url, fourchette] of FOYER.map(([u, f]) => [u, f] as const)) {
  const p = pages.get(url); if (!p) continue;
  const m = fourchette.exec(p.texte); if (!m) continue;
  const autour = p.texte.slice(m.index, m.index + 700);
  const l = url.startsWith('/en/') ? 'en' : 'fr';
  const att = `Prämien_EU ${l === 'fr' ? 'du' : 'file of'} ${dateTexte(new Date(`${DATE_UE}T00:00`), l)}`;
  if (!autour.includes(att)) ko(RK, url, `exemple du foyer sans la source datée « ${att} » (src/data/primes-eu-fr-2027.json)`);
}
for (const url of ['/', '/en/']) {
  const p = pages.get(url); if (!p) continue;
  if (![...p.hrefs].some((h) => h.startsWith('https://www.priminfo.admin.ch/'))) ko(RK, url, 'aucun lien vers priminfo.admin.ch');
  /* Encadré saisonnier : sa source suit son état (LAMal en automne, circulaire 18a de l'AFC en décembre). */
  const etat = calculerSaison(AUJ);
  const saison = /<p class="saison"[^>]*>([\s\S]*?)<\/p>/.exec(p.body)?.[1] ?? '';
  const liens = [...saison.matchAll(/href="([^"]*)"/g)].map((m) => decode(m[1]));
  if (etat.mode === 'masque') { if (saison) ko(RK, url, 'encadré saisonnier affiché hors saison'); }
  else {
    if (!liens.includes(SOURCE_SAISON[etat.mode])) ko(RK, url, `encadré saisonnier (${etat.mode}) sans sa source ${SOURCE_SAISON[etat.mode]}`);
    const autre = SOURCE_SAISON[etat.mode === 'lamal' ? 'pilier' : 'lamal'];
    if (liens.includes(autre) || p.body.includes(`href="${autre.replace(/&/g, '&amp;')}"`)) ko(RK, url, `source de l'autre saison (${autre}) sur l'accueil`);
  }
}

/* ---------- L. Nombres en français ---------- */
/* Pages françaises : jamais de virgule comme séparateur de milliers devant une unité (« 7,373 CHF » se lit 7 francs). */
{
  const VIRG = /\b\d{1,3},\d{3}(?!\d)\s?(?:CHF|francs|€|EUR)/;
  for (const p of pages.values()) {
    if (p.noindex || p.url.startsWith('/en/')) continue;
    for (const t of [p.description, p.texte, ...chaines(p.ld).map((x) => norm(decode(x)))]) { const m = VIRG.exec(t); if (m) ko(RL, p.url, `séparateur de milliers anglais : « ${m[0]} »`); }
  }
}

/* ---------- M. Droit d'option ---------- */
/* Toute réponse autonome (réponses JSON-LD, situations de l'accueil, descriptions) qui donne le délai de 3 mois pour choisir
   entre la LAMal et l'assurance française dit à qui il s'applique (ressortissants suisses, de l'UE ou de l'AELE, OFSP). */
{
  const DELAI = /(?:3|trois|three) (?:mois|months)/i, CHOIX = /choisir|choose|choice|choix/i, ASSU = /fran[çc]ais|French/;
  /* Titulaires du droit d'option : ressortissants suisses et de l'UE (CLEISS : « communautaires et suisses » ; OFSP :
     « ressortissants UE »). L'AELE et le Royaume-Uni n'y sont pas nommés : jamais parmi les titulaires, et aucune phrase ne
     les range avec les ressortissants d'États tiers « assurés en Suisse sur demande ». */
  const QUI = /(?:suisse|Swiss)[^.]{0,30}(?:UE|\bEU\b)/;
  const TROP = /AELE|EFTA|Royaume-Uni|\bUK\b/;
  const AMALGAME = /que s(?:i|’il|'il)s? (?:vous )?le demand|que sur demande|only (?:if|when) (?:they|you) ask|only on request/i;
  let vus = 0;
  for (const p of pages.values()) {
    if (p.noindex) continue;
    const autonomes = [...reponses(p).map((x) => x.a)];
    if (p.url === '/' || p.url === '/en/') autonomes.push(...[...p.body.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((m) => texte(m[1])), p.description);
    else autonomes.push(p.description);
    for (const a of autonomes) for (const ph of a.split(/(?<=[.!?])\s+/)) {
      if (!(DELAI.test(ph) && CHOIX.test(ph) && ASSU.test(ph) && /LAMal/.test(ph))) continue;
      vus++;
      if (!QUI.test(ph)) ko(RM, p.url, `délai du droit d’option sans dire à qui il s’applique (Suisse, UE) : « ${ph.slice(0, 160)} »`);
      const titulaires = ph.split(/(?:3|trois|three) (?:mois|months)/i)[0];
      if (TROP.test(titulaires)) ko(RM, p.url, `AELE ou Royaume-Uni rangés parmi les titulaires du droit d’option : « ${ph.slice(0, 160)} »`);
    }
  }
  if (vus < 2) ko(RM, '-', `${vus} réponse(s) sur le droit d’option lues : contrôle vide ?`);
  /* L'assurance « sur demande » ne vaut que pour les ressortissants d'un pays hors UE/AELE/Royaume-Uni (OFSP) : toute phrase
     qui la mentionne nomme cette exclusion, sinon elle range implicitement l'AELE et le Royaume-Uni avec les États tiers. */
  const HORS = /hors (?:de l’)?UE[^.]{0,20}AELE[^.]{0,20}Royaume-Uni|outside the EU[^.]{0,20}EFTA[^.]{0,20}(?:UK|United Kingdom)/i;
  /* Affiliation d'office : réservée au frontalier titulaire du droit d'option (CLEISS, OFSP). */
  const OFFICE = /affiliée? d’office|enrolled in LAMal (?:\([^)]*\) )?automatically|automatically enrolled/i;
  const FRONT = /frontali|cross-border|droit d’option|right of option|option right|Genève|Geneva|choix|choice|form/i;
  const TITULAIRE = /titulaire du droit d’option|entitled to the option|(?:suisse|Swiss)[^.]{0,30}(?:UE|\bEU\b)/;
  for (const p of pages.values()) {
    if (p.noindex) continue;
    const r = reponses(p);
    for (const ph of [p.texte, p.description, ...r.map((x) => x.a)].join(' \n ').split(/(?<=[.!?])\s+/)) {
      if (/droit d’option|right of option|nationalit|ressortissant|national|frontalier|cross-border/i.test(ph) && AMALGAME.test(ph) && !HORS.test(ph)) ko(RM, p.url, `assurance sur demande sans l’exclusion hors UE/AELE/Royaume-Uni : « ${ph.slice(0, 160)} »`);
    }
    /* Réponses autonomes (JSON-LD) : délai de 3 mois du choix et affiliation d'office qualifiés dans la réponse même. */
    for (const { q, a } of r) {
      const choix = /LAMal/.test(q + ' ' + a) && /fran[çc]ais|French/.test(q + ' ' + a) && /choisir|choose|choix|choice|option/i.test(q + ' ' + a);
      if (choix && DELAI.test(a) && !QUI.test(a)) ko(RM, p.url, `réponse « ${q.slice(0, 60)} » : délai de 3 mois sans dire à qui il s’applique`);
      for (const ph of a.split(/(?<=[.!?])\s+/)) if (OFFICE.test(ph) && !TITULAIRE.test(ph)) ko(RM, p.url, `affiliation d’office sans la réserver au titulaire du droit d’option : « ${ph.slice(0, 160)} »`);
    }
    /* Texte visible : même règle pour toute phrase sur l'affiliation d'office du frontalier (contexte frontalier ou option). */
    const phs = [p.texte, p.description].join(' \n ').split(/(?<=[.!?])\s+/);
    for (const [i, ph] of phs.entries()) if (OFFICE.test(ph) && FRONT.test((phs[i - 1] ?? '') + ' ' + ph) && !TITULAIRE.test(ph)) ko(RM, p.url, `affiliation d’office sans la réserver au titulaire du droit d’option : « ${ph.slice(0, 160)} »`);
  }
  /* Kit RH en PDF (scripts/kit-rh.mjs, PDF régénérés depuis ce texte) : le délai et l'affiliation d'office réservés aux
     ressortissants suisses et de l'UE, les autres nationalités nommées. */
  {
    const kit = readFileSync(join(import.meta.dirname, '..', 'scripts', 'kit-rh.mjs'), 'utf8');
    for (const [w, msg] of [[/Ressortissant suisse ou de l’UE, il a <b>3 mois/, 'FR : délai sans « Ressortissant suisse ou de l’UE »'], [/Swiss and EU nationals have <b>3 months/, 'EN : délai sans « Swiss and EU nationals »'], [/Autres nationalités, dont AELE et Royaume-Uni/, 'FR : autres nationalités absentes'], [/Other nationalities, including EFTA and the UK/, 'EN : autres nationalités absentes']] as const) if (!w.test(kit)) ko(RM, 'scripts/kit-rh.mjs', msg);
  }
  for (const nom of ['llms.txt', 'llms-full.txt']) {
    const f = join(OUT, nom); if (!existsSync(f)) continue;
    for (const ph of readFileSync(f, 'utf8').split(/(?<=[.!?])\s+|\n/)) if (OFFICE.test(ph) && FRONT.test(ph) && !TITULAIRE.test(ph)) ko(RM, '/' + nom, `affiliation d’office sans la réserver au titulaire du droit d’option : « ${ph.slice(0, 160)} »`);
  }
}

/* ---------- N. Dates de modification ---------- */
/* Une seule date de modification par page : celle du JSON-LD (WebPage, Article…), du sitemap (lastmod) et du « Mis à jour
   le » visible concordent ; une page qui dit un délai expiré n'est pas datée d'avant cette expiration. */
{
  const sm = existsSync(join(OUT, 'sitemap.xml')) ? readFileSync(join(OUT, 'sitemap.xml'), 'utf8') : '';
  const LASTMOD = new Map<string, string>();
  for (const m of sm.matchAll(/<url>\s*<loc>([^<]+)<\/loc>[\s\S]*?<lastmod>([^<]+)<\/lastmod>/g)) LASTMOD.set(new URL(m[1]).pathname, m[2].slice(0, 10));
  if (LASTMOD.size < 50) ko(RN, '/sitemap.xml', `${LASTMOD.size} lastmod lus : contrôle vide ?`);
  const TYPES = new Set(['WebPage', 'Article', 'CollectionPage', 'AboutPage', 'ContactPage', 'FAQPage', 'WebApplication', 'NewsArticle']);
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  let vus = 0;
  for (const p of pages.values()) {
    if (p.noindex) continue;
    const dates: string[] = [];
    parcourir(p.ld, (n) => { const t = [n['@type']].flat().map(String); if (t.some((x) => TYPES.has(x)) && typeof n.dateModified === 'string') dates.push(n.dateModified.slice(0, 10)); });
    if (!dates.length) continue;
    vus++;
    if (new Set(dates).size > 1) ko(RN, p.url, `dateModified divergentes dans le JSON-LD : ${[...new Set(dates)].join(', ')}`);
    const dm = dates.sort().pop()!;
    const lm = LASTMOD.get(p.url);
    if (lm && lm !== dm) ko(RN, p.url, `lastmod ${lm} ≠ dateModified ${dm}`);
    const vis = /(?:Mis à jour le|Updated on) (1er|\d{1,2}) ([A-Za-zéû]+) (20\d\d)/.exec(p.texte);
    if (vis && MOIS[vis[2].toLowerCase()] !== undefined) {
      const d = iso(new Date(Number(vis[3]), MOIS[vis[2].toLowerCase()], vis[1] === '1er' ? 1 : Number(vis[1])));
      if (d !== dm) ko(RN, p.url, `« ${vis[0]} » ≠ dateModified ${dm}`);
    }
    for (const m of p.texte.matchAll(/(?:a expiré le|passed on) (?:\w+ )?(1er|\d{1,2}) ([a-zéû]+) (20\d\d)/gi)) {
      const k = MOIS[m[2].toLowerCase()]; if (k === undefined) continue;
      const lend = iso(new Date(Number(m[3]), k, (m[1] === '1er' ? 1 : Number(m[1])) + 1));
      if (dm < lend) ko(RN, p.url, `dit « ${m[0]} » mais datée du ${dm}`);
    }
  }
  if (vus < 50) ko(RN, '-', `${vus} pages datées lues : contrôle vide ?`);
}

/* ---------- O. Formulations exactes ---------- */
{
  let services = 0, subsides = 0, champs = 0;
  for (const p of pages.values()) {
    const tout = [p.texte, p.description, ...chaines(p.ld)].join(' \n ');
    if (/(?:LPP|pension)[^.]{0,40}\b(?:dès|from)\s+(?:an annual salary of\s+)?(?:CHF[\s ]?)?23[\s  ,']?040/i.test(tout)) ko(RO, p.url, 'seuil LPP « dès / from 23 040 » (le salaire doit dépasser le seuil)');
    if (/l’un ou l’autre de ces montants|one amount or the other/i.test(tout)) ko(RO, p.url, 'fourchette de primes dite « l’un ou l’autre »');
    /* Économie « d'autant » sur une prime plus basse : vraie à Genève (barème indépendant de la prime, plafonné à la prime),
       fausse à Vaud (le subside dépend de la prime) ; jamais promise hors du contexte genevois, et toujours avec sa limite. */
    const phsO = tout.split(/(?<=[.!?])\s+/);
    for (const [i, ph] of phsO.entries()) if (/(?:réduit|baisse) (?:donc )?d’autant ce que vous payez|lowers what you pay by the same amount/i.test(ph)) {
      subsides++;
      if (!/tant que la prime reste supérieure|as long as the premium stays above/i.test(ph)) ko(RO, p.url, `« ${ph.slice(0, 90)} » sans la limite du subside`);
      if (!/Genève|Geneva/.test((phsO[i - 1] ?? '') + ' ' + ph)) ko(RO, p.url, `« ${ph.slice(0, 90)} » : économie « d’autant » promise hors de Genève (fausse à Vaud)`);
    }
    if (/la plus basse de chaque canton|lowest [^"]{0,20}premium in each canton/i.test(tout)) ko(RO, p.url, 'liste nommée « de chaque canton » alors qu’elle donne une région de primes');
    for (const tr of p.body.match(/<(tr|li)\b[\s\S]*?<\/\1>/g) ?? []) if (/n’a pas pu|could not be/.test(tr) && /grille tarifaire, lue|price list, read/.test(tr)) ko(RO, p.url, 'tarif non lu présenté comme « grille tarifaire, lue »');
    parcourir(p.ld, (n) => { if ([n['@type']].flat().includes('Service') && /rappel|call-back/i.test(String(n.name ?? ''))) { services++; if (!/habitent en Suisse|live in Switzerland/.test(String(n.description ?? ''))) ko(RO, p.url, 'Service de rappel sans la condition de résidence en Suisse'); } });
    for (const m of p.body.matchAll(/<input\b[^>]*placeholder="([^"]*)"[^>]*>/g)) { if (/postal-code/.test(m[0])) continue; const v = decode(m[1]); if (/\d{4}/.test(v.replace(/[\s  ,']/g, ''))) { champs++; if (!/^(ex\.|e\.g\.) /.test(v) && !/[a-zé]/i.test(v) && !/^\d{2}\.\d{2}\.\d{4}$/.test(v) && !/^0\d{2} /.test(v)) ko(RO, p.url, `exemple de saisie « ${v} » sans « ex. / e.g. »`); if (/^e\.g\. [\d,]*,\d/.test(v)) ko(RO, p.url, `exemple « ${v} » : la virgule de milliers est lue comme décimale par les champs`); } }
  }
  for (const nom of ['llms.txt', 'llms-full.txt']) {
    const f = join(OUT, nom); if (!existsSync(f)) { ko(RO, '/' + nom, 'absent'); continue; }
    for (const ph of readFileSync(f, 'utf8').split(/(?<=[.!?;])\s+|\n/)) if (!ph.startsWith('#') && /être rappelé|called back|vous rappelle|calls you back/.test(ph) && !/Suisse|Switzerland/.test(ph)) ko(RO, '/' + nom, `« ${ph.slice(0, 100)} » sans la condition de résidence`);
  }
  if (!services) ko(RO, '-', 'aucun Service de rappel lu : contrôle vide ?');
  if (!subsides) ko(RO, '-', 'aucune phrase du subside lue : contrôle vide ?');
  if (champs < 3) ko(RO, '-', `${champs} exemples de saisie lus : contrôle vide ?`);
}

/* Repères éditoriaux indicatifs. Un dépassement se revoit après mesure de la page. */
for (const url of ["/", "/en/", ...Object.values(OUTILS), ...Object.values(OUTILS_EN), ...Object.values(chemins)]) {
  const p = pages.get(url);
  assert.ok(p?.titre && p.description.trim(), "Métadonnées manquantes sur " + url);
  for (const [champ, valeur, limite] of [["titre", p.titre, 60], ["description", p.description, 160]] as const) {
    const taille = [...norm(valeur)].length;
    if (taille > limite) console.warn("À relire", url, champ, taille, "caractères");
  }
}

/* Observatoire. Contrôler les fichiers effectivement servis et le contenu avant hydratation. */
{
  const lire = (nom: string) => readFileSync(join(OUT, "data", "observatoire", nom), "utf8");
  for (const nom of [...ids.map(id => fichier(id, "json")), ...Object.keys(complements).map(id => id + ".json")]) {
    const d = JSON.parse(lire(nom));
    for (const k of ["periode", "territoire", "statut", "unites", "methode", "version", "reutilisation", "url"]) assert.ok(d[k], nom + " " + k);
    assert.ok(d.sources.length > 0 && d.sources.every((x: string) => new URL(x).protocol === "https:"), nom);
    for (const k of ["date_reference", "publication_jeu"]) assert.match(d[k], /^\d{4}-\d{2}-\d{2}$/, nom);
  }
  for (const id of ids) {
    assert.deepEqual(JSON.parse(lire(fichier(id, "json"))).lignes, lignes[id]);
    assert.equal(lire(fichier(id, "csv")), csv(lignes[id]));
  }
  assert.deepEqual(lignes.frontaliers.map(x => x.assures_lamal), [1, 2, 4, 2, 1]);
  assert.deepEqual(lignes.frontaliers.map(x => x.urssaf_an_eur), [3822, 3822, 3822, 6044, 3822]);
  assert.equal(lignes.frontaliers[2].lamal_min_an_chf, 6452);
  assert.equal(lignes.frontaliers[2].lamal_max_an_chf, 26857);
  assert.equal(lignes.frontaliers[4].hors_comparaison, 3);
  assert.equal(lignes.frontaliers[0].urssaf_an_chf, lignes.frontaliers[2].urssaf_an_chf);
  assert.deepEqual([0,2].map(i => lignes.frontaliers[i].ecart_min_lamal_moins_urssaf_chf), [-1042, 2898]);
  assert.equal(lignes["primes-ue"].length, 180);
  assert.equal(lignes.cantons.length, 6);
  for (const [id, produire] of Object.entries(complements)) {
    const d = JSON.parse(lire(id + ".json"));
    assert.deepEqual(d.lignes, produire().lignes, id);
    assert.ok(d.lignes.length && d.version && d.unites, id);
  }
  for (const r of complements["primes-2027-regions"]().lignes) {
    if (r.canton === "BE") assert.equal(r.territoire, "partiel");
    for (const p of r.profils) {
      const valeurs = p.offres.map(o => o.prime_chf).sort((a,b) => a-b);
      const n = valeurs.length;
      assert.ok(n && p.offres.every(o => o.assureur && o.produit && o.prime_chf > 0));
      assert.ok(Math.abs((valeurs[(n-1)>>1] + valeurs[n>>1]) / 2 - p.mediane_chf) < 0.00501);
    }
  }
  for (const l of ["fr", "en"] as const) {
    const p = pages.get(chemins[l]);
    assert.ok(p);
    const fichiers = new Set<string>();
    let catalogues = 0, series = 0;
    parcourir(p.ld, n => {
      if (n["@type"] === "Dataset") {
        series++;
        for (const k of ["isBasedOn", "spatialCoverage", "temporalCoverage", "datePublished", "dateModified", "version"]) assert.ok(n[k], k);
        assert.equal((n.distribution as unknown[]).length, 2);
      }
      if (n["@type"] === "DataDownload") fichiers.add(new URL(String(n.contentUrl)).pathname);
      if (n["@type"] === "DataCatalog") { catalogues++; assert.equal((n.dataset as unknown[]).length, 7); }
    });
    assert.equal(catalogues, 1);
    assert.equal(series, 7);
    assert.equal(fichiers.size, 14);
    for (const f of fichiers) assert.ok(p.hrefs.has(f) && existsSync(join(OUT, f)), f);
    for (const ligne of lignes.frontaliers) assert.ok(p.texte.includes(norm(nombre(ligne.lamal_min_an_chf,0,l))));
    for (const c of CANTONS) {
      const url = (l === "fr" ? PAGES_DONNEES : PAGES_DONNEES_EN).communes3a + SLUG_CANTON_3A[l][c] + "/";
      const t = pages.get(url);
      assert.ok(t, url);
      const faq = reponses(t).map(x => x.a).join(" ");
      for (const x of [table(c).min, table(c).max]) {
        const entier = norm(nombre(x.economie,0,l));
        assert.ok(norm(t.description).includes(entier) && faq.includes(entier), url + " " + entier);
        assert.ok(t.texte.includes(norm(nombre(x.economie,2,l))), url + " " + x.commune);
      }
    }
  }
  console.log("Observatoire : exports, foyers, médianes et arrondis FR/EN vérifiés");
}

/* ---------- Bilan ---------- */
const total = [...echecs.values()].reduce((a, l) => a + l.length, 0);
for (const r of [...REGLES, 'page']) {
  const l = echecs.get(r) ?? [];
  if (r === 'page' && !l.length) continue;
  console.log(`${l.length ? 'ÉCHEC' : 'OK   '} ${r}${l.length ? ` (${l.length})` : ''}`);
  for (const m of l) console.log('  - ' + m);
}
console.log(`faits : ${pages.size} pages, ${phrasesDatees} dates passées lues : ${total ? `${total} échec(s)` : 'tout est conforme'}`);
process.exit(total ? 1 : 0);
