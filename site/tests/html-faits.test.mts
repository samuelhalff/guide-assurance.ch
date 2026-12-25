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
//     autre date.
//  F. Confidentialité : sur les pages des outils dont une demande de rappel reprend une partie du profil (et sur l'accueil,
//     la page des outils, les guides qui les présentent, llms.txt), toute phrase qui dit que les saisies ne nous parviennent
//     pas dit aussi, dans la même phrase ou la suivante, ce que transmet une demande de rappel.
//  G. Subsides : Genève, une phrase qui dit que le subside ne dépend pas de la prime dit aussi qu'il est plafonné à la prime
//     effective ; Fribourg, le résumé des limites donne la limite propre à la personne seule avec enfant (données).
//  H. Frontaliers : la réserve sur les chiffres français provisoires (taux, abattement, date de vérification) figure avant
//     le premier champ du simulateur et dans la ligne du simulateur de llms.txt ; aucune phrase ne dit que le choix engage
//     tout le foyer sans dire qu'il vaut pour la famille à charge (un conjoint frontalier a son propre droit d'option).
//  I. 3e pilier : le plafond sans caisse de pension (36 864 CHF en 2027) n'apparaît jamais sans sa condition de 20 % du
//     revenu (descriptions, réponses JSON-LD, résumés de llms.txt) ; la carte « Économie d'impôt 3a » de l'accueil donne le
//     plafond de l'année fiscale des barèmes du calculateur, avec cette année.
//  J. Comparateur : la réponse « jusqu'à quand résilier » (visible et JSON-LD) donne le changement au 1er juillet et sa
//     condition (CONDITION_JUILLET) quand il précède le prochain 1er janvier ; le premier champ du comparateur précède la
//     phrase de confidentialité et le partage ; la source des primes (priminfo.admin.ch) est un lien visible.
//  K. Sources à côté des chiffres : l'exemple chiffré du foyer frontalier cite le fichier Prämien_EU de l'OFSP et sa date ;
//     le cartouche de l'accueil lie priminfo.admin.ch et Fedlex.
//  D. Graphe des rubriques : chaque rubrique de la navigation (HUBS, src/lib/nav.ts) lie toutes ses pages filles
//     indexables (un niveau sous son adresse), et chaque fille lie sa rubrique, en français et en anglais.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import * as C from '../src/lib/couverture.ts';
import { CONDITION_JUILLET, aujourdhuiZurich, calendrierLamal } from '../src/lib/engines/delais.ts';
import { HUBS, filleDe } from '../src/lib/nav.ts';

const OUT = process.env.HTML_OUT ?? join(import.meta.dirname, '..', 'out');
if (!existsSync(join(OUT, 'index.html'))) { console.log(`ÉCHEC : ${OUT}/index.html absent, lancer npm run build d'abord`); process.exit(1); }

const echecs = new Map<string, string[]>();
const ko = (regle: string, page: string, msg: string) => { if (!echecs.has(regle)) echecs.set(regle, []); echecs.get(regle)!.push(`${page} : ${msg}`); };
const RA = 'A. couverture', RB = 'B. délais passés', RC = 'C. réponses citables', RD = 'D. rubriques et filles';
const RE = 'E. fraîcheur des taux 3a', RF = 'F. confidentialité et rappel', RG = 'G. subsides', RH = 'H. frontaliers', RI = 'I. plafonds 3a', RJ = 'J. comparateur', RK = 'K. sources des chiffres';
const REGLES = [RA, RB, RC, RD, RE, RF, RG, RH, RI, RJ, RK];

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
type Page = { url: string; body: string; texte: string; description: string; noindex: boolean; ld: unknown[]; hrefs: Set<string> };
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
  pages.set(urlDe(f), { url: urlDe(f), body, texte: texte(body), description, noindex: /<meta\b[^>]*name="robots"[^>]*noindex/i.test(head), ld, hrefs });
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
  ['/simulateur-frontalier/', /Urssaf calcule/, [/8 %/, /provisoires/, /23 novembre 2026/]],
  ['/en/cross-border-calculator/', /Urssaf calculate/, [/8%/, /provisional/, /23 November 2026/]],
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
  const dernier: string = H3.releves.map((r: { date: string }) => r.date).sort().pop();
  const fraisMax: string = [FR3.verifie_le, ...Object.values(FR3.comptes).map((f) => (f as { lu_le: string }).lu_le)].sort().pop()!;
  const dch = (iso: string) => iso.split('-').reverse().join('.');
  for (const url of ['/3e-pilier/taux-3a/', '/en/pillar-3a/interest-rates/']) {
    const p = pages.get(url); if (!p) { ko(RE, url, 'page absente de out/'); continue; }
    if (!p.texte.includes(dch(dernier))) ko(RE, url, `date du dernier relevé (${dch(dernier)}) absente du texte`);
    let ds: Noeud | null = null, wp: Noeud | null = null;
    parcourir(p.ld, (n) => { if (n['@type'] === 'Dataset') ds = n; if (n['@type'] === 'WebPage') wp = n; });
    if (!ds) { ko(RE, url, 'Dataset absent'); continue; }
    const d = ds as Noeud;
    if (String(d.dateModified) < dernier || String(d.dateModified) < fraisMax) ko(RE, url, `Dataset dateModified ${d.dateModified} < ${dernier} (taux) ou ${fraisMax} (frais)`);
    if (!String(d.temporalCoverage).endsWith(String(d.dateModified))) ko(RE, url, `temporalCoverage ${d.temporalCoverage} ne finit pas à ${d.dateModified}`);
    if (wp && String((wp as Noeud).dateModified) < fraisMax) ko(RE, url, `WebPage dateModified < ${fraisMax}`);
    const autres = Object.values(FR3.comptes).some((f) => (f as { lu_le: string }).lu_le !== FR3.verifie_le);
    if (autres) for (const m of p.texte.matchAll(/(?:[Ff]rais|[Ff]ees)[^.]{0,80}?(?:lu(?:es|s)?|read) (?:le|on) (\d\d\.\d\d\.\d{4})(?! \()/g))
      if (m[1] === dch(FR3.verifie_le) && !/titres|securities/.test(m[0])) ko(RE, url, `date de frais affichée seule alors que des comptes ont été lus à une autre date : « ${m[0]} »`);
  }
}

/* ---------- F. Confidentialité et demande de rappel ---------- */
{
  const DENI = /ne nous parvien|ne les re[çc]oivent pas|ne recevons (?:ni|pas|rien|aucun)|ne (?:nous )?(?:est|sont) pas (?:envoy|transmis)|n['’]est envoy|aucune donnée saisie|do(?:es)? not reach us|never reach us|not sent to (?:us|our)|we receive (?:neither|none|nothing)|we do not receive/i;
  const EXCEPTION = /rappel|call[- ]?back|sauf |except|unless|only if|que si/i;
  const URLS = ['/', '/en/', '/outils/', '/en/tools/', '/assurance-maladie/comparateur/', '/en/health-insurance/compare/', '/simulateur-frontalier/',
    '/en/cross-border-calculator/', '/frontaliers/', '/en/cross-border-workers/', '/methodologie/', '/en/methodology/', '/confidentialite/', '/en/privacy/'];
  const sources: [string, string][] = URLS.map((u) => [u, pages.get(u)?.texte ?? '']);
  for (const nom of ['llms.txt', 'llms-full.txt']) { const f = join(OUT, nom); if (existsSync(f)) sources.push(['/' + nom, readFileSync(f, 'utf8')]); }
  let vues = 0;
  for (const [url, txt] of sources) {
    if (!txt) { ko(RF, url, 'page absente de out/'); continue; }
    const phrases = txt.split(/(?<=[.!?])\s+/);
    phrases.forEach((ph, i) => {
      if (!DENI.test(ph)) return;
      vues++;
      if (!EXCEPTION.test(ph) && !EXCEPTION.test(phrases[i + 1] ?? '')) ko(RF, url, `promesse sans la demande de rappel : « ${ph.slice(0, 160)} »`);
    });
  }
  if (vues < 8) ko(RF, '-', `${vues} phrases de confidentialité lues : contrôle vide ?`);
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
  const ENG = /(?:PROVISOIRE_VERIFIE_LE = ")(\d{4})-(\d\d)-(\d\d)/.exec(readFileSync(new URL('../src/lib/engines/frontaliers.ts', import.meta.url), 'utf8'));
  const verif = ENG ? `${Number(ENG[3])} ` : '';
  for (const [url, l] of [['/simulateur-frontalier/', 'fr'], ['/en/cross-border-calculator/', 'en']] as const) {
    const p = pages.get(url); if (!p) { ko(RH, url, 'page absente de out/'); continue; }
    const avant = texte(p.body.slice(0, Math.max(0, p.body.search(/<input\b/i))));
    const re = l === 'fr' ? /taux de \d+ % et l’abattement de [\d ]+ € [^.]*provisoires au (\d+) / : /\d+% rate and the €[\d,]+ allowance [^.]*provisional as of (?:\w+ )?(\d+) /;
    const m = re.exec(avant);
    if (!m) ko(RH, url, 'réserve sur les chiffres français provisoires absente avant le premier champ du simulateur');
    else if (verif && `${m[1]} ` !== verif) ko(RH, url, `date de vérification affichée ${m[1]}, moteur ${verif}`);
  }
  const llms = existsSync(join(OUT, 'llms.txt')) ? readFileSync(join(OUT, 'llms.txt'), 'utf8') : '';
  const ligne = llms.split('\n').find((x) => x.includes('/simulateur-frontalier/)')) ?? '';
  if (!/provisoires/.test(ligne)) ko(RH, '/llms.txt', 'ligne du simulateur sans la réserve sur les chiffres provisoires');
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
    if (r.length !== 1) { ko(RJ, url, `${r.length} réponse(s) sur la résiliation`); }
    else if (julAvant && !r[0].a.toLowerCase().includes(CONDITION_JUILLET[l].avec.toLowerCase())) ko(RJ, url, 'réponse sur la résiliation sans le changement au 1er juillet et sa condition');
    else if (julAvant && !p.texte.toLowerCase().includes(CONDITION_JUILLET[l].avec.toLowerCase())) ko(RJ, url, 'changement au 1er juillet absent du texte visible');
    const champ = p.body.search(/<input\b/i), prive = p.body.search(/class="prive"/), partage = p.body.search(/class="partage"/);
    if (champ < 0 || (prive >= 0 && prive < champ) || (partage >= 0 && partage < champ)) ko(RJ, url, 'le premier champ ne précède pas la confidentialité et le partage');
    if (![...p.hrefs].some((h) => /^https:\/\/www\.priminfo\.admin\.ch\//.test(h))) ko(RJ, url, 'aucun lien visible vers priminfo.admin.ch');
  }
}

/* ---------- K. Sources des chiffres ---------- */
for (const [url, fourchette] of FOYER.map(([u, f]) => [u, f] as const)) {
  const p = pages.get(url); if (!p) continue;
  const m = fourchette.exec(p.texte); if (!m) continue;
  const autour = p.texte.slice(m.index, m.index + 700);
  if (!/Prämien_EU (?:du|file of) \d{1,2} /.test(autour)) ko(RK, url, 'exemple du foyer sans la source datée (fichier Prämien_EU de l’OFSP)');
}
for (const url of ['/', '/en/']) {
  const p = pages.get(url); if (!p) continue;
  if (![...p.hrefs].some((h) => h.startsWith('https://www.priminfo.admin.ch/'))) ko(RK, url, 'aucun lien vers priminfo.admin.ch');
  if (![...p.hrefs].some((h) => h.startsWith('https://www.fedlex.admin.ch/'))) ko(RK, url, 'aucun lien vers Fedlex');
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
