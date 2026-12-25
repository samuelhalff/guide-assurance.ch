// node mockups/tests/delais.test.js
import * as D from '../src/lib/engines/delais.ts';
const f = d => d ? `${String(d.getDate()).padStart(2,'0')}.${String(d.getMonth()+1).padStart(2,'0')}.${d.getFullYear()}` : null;
const p = s => { const [d,m,y] = s.split('.').map(Number); return new Date(y, m-1, d); };
let n = 0, ko = 0;
function eq(nom, got, exp) { n++; if (JSON.stringify(got) !== JSON.stringify(exp)) { ko++; console.log('ÉCHEC', nom, '\n  obtenu ', got, '\n  attendu', exp); } }

// Outils de date
eq('31.12 -3 mois', f(D.moinsMois(p('31.12.2026'), 3)), '30.09.2026');
eq('31.03 -3 mois', f(D.moinsMois(p('31.03.2027'), 3)), '31.12.2026');
eq('28.02 (fin de mois) -3', f(D.moinsMois(p('28.02.2027'), 3)), '30.11.2026');
eq('29.02.2028 -3', f(D.moinsMois(p('29.02.2028'), 3)), '30.11.2027');
eq('15.01 -3', f(D.moinsMois(p('15.01.2027'), 3)), '15.10.2026');
eq('31.05 -1', f(D.moinsMois(p('31.05.2027'), 1)), '30.04.2027');
eq('29.02.2028 +1 an', f(D.plusAns(p('29.02.2028'), 1)), '28.02.2029');
eq('28.02.2027 +1 an (fin de mois)', f(D.plusAns(p('28.02.2027'), 1)), '29.02.2028');

// LAMal
const L = (t, std) => { const r = D.lamal(p(t), std); return [f(r.fin), f(r.dl), r.manque ? f(r.manque.fin) : null]; };
eq('22.11.2026 autre', L('22.11.2026', false), ['31.12.2026', '30.11.2026', null]);
eq('22.11.2026 std', L('22.11.2026', true), ['31.12.2026', '30.11.2026', null]);
eq('30.11.2026 dernier jour', L('30.11.2026', false), ['31.12.2026', '30.11.2026', null]);
eq('01.12.2026 autre : manqué', L('01.12.2026', false), ['31.12.2027', '30.11.2027', '31.12.2026']);
eq('01.12.2026 std : manqué, 30.06', L('01.12.2026', true), ['30.06.2027', '31.03.2027', '31.12.2026']);
eq('31.03.2027 std', L('31.03.2027', true), ['30.06.2027', '31.03.2027', null]);
eq('01.04.2027 std : manqué 30.06', L('01.04.2027', true), ['31.12.2027', '30.11.2027', '30.06.2027']);
eq('15.07.2027 std', L('15.07.2027', true), ['31.12.2027', '30.11.2027', null]);
eq('31.12.2026 autre : manqué', L('31.12.2026', false), ['31.12.2027', '30.11.2027', '31.12.2026']);
eq('01.01.2027 autre', L('01.01.2027', false), ['31.12.2027', '30.11.2027', null]);
// Jours fériés nationaux retenus : Pâques calculé, réception avancée au jour ouvrable précédent
eq('Pâques 2024, 2029, 2027', [2024, 2029, 2027].map((y) => f(D.paques(y))), ['31.03.2024', '01.04.2029', '28.03.2027']);
eq('fériés 2029', D.feries(2029).map(f), ['01.01.2029', '02.01.2029', '30.03.2029', '02.04.2029', '10.05.2029', '21.05.2029', '01.08.2029', '25.12.2029', '26.12.2029']);
eq('31.03.2029 samedi, 30.03 Vendredi saint → jeudi 29.03', f(D.ouvrable(p('31.03.2029'))), '29.03.2029');
eq('31.03.2024 dimanche de Pâques, 29.03 Vendredi saint → jeudi 28.03', f(D.ouvrable(p('31.03.2024'))), '28.03.2024');
eq('02.01.2027 samedi, 01.01 férié → jeudi 31.12.2026', f(D.ouvrable(p('02.01.2027'))), '31.12.2026');
eq('26.12.2027 dimanche, 25.12 samedi → vendredi 24.12', f(D.ouvrable(p('26.12.2027'))), '24.12.2027');
eq('jour ouvrable ordinaire inchangé', f(D.ouvrable(p('30.11.2026'))), '30.11.2026');
{ const r = D.lamal(p('01.01.2029'), true); eq('calculateur, juillet 2029 : réception jeudi 29.03, date du texte 31.03', [f(r.dl), r.dlLegal ? f(r.dlLegal) : null], ['29.03.2029', '31.03.2029']); }

// Échéance un week-end : réception avancée au vendredi, date du texte gardée dans dlLegal
eq('30.11.2025 dimanche → vendredi 28.11', L('20.11.2025', false), ['31.12.2025', '28.11.2025', null]);
eq('dlLegal du dimanche', f(D.lamal(p('20.11.2025'), false).dlLegal), '30.11.2025');
eq('dlLegal absent en semaine', D.lamal(p('22.11.2026'), false).dlLegal, null);
eq('le samedi 29.11.2025, échéance déjà manquée', L('29.11.2025', false), ['31.12.2026', '30.11.2026', '31.12.2025']);
eq('poster 7 j avant', f(D.lamal(p('22.11.2026'), false).poster), '23.11.2026');

// LCA
const C = (t, o) => { const r = D.lca(p(t), o); return [f(r.fin), f(r.dl), r.manque ? f(r.manque.fin) : null, r.incertain]; };
const o = (e, d, x={}) => Object.assign({ echeance: e ? p(e) : null, debut: d ? p(d) : null, preavis: 3, annuel: false }, x);
eq('contrat ancien, échéance 31.12, délai passé', C('22.11.2026', o('31.12.2026', '01.01.2015')), ['31.12.2027', '30.09.2027', '31.12.2026', []]);
eq('début 01.01.2026 : pas avant 31.12.2028', C('22.11.2026', o('31.12.2026', '01.01.2026')), ['31.12.2028', '29.09.2028', null, []]); // 30.09.2028 est un samedi
eq('début 01.07.2025, échéance 31.12 : pas avant 30.06.2028 → 31.12.2028', C('22.11.2026', o('31.12.2026', '01.07.2025')), ['31.12.2028', '29.09.2028', null, []]);
eq('début 01.01.2024 : 3e année finit 31.12.2026, délai manqué', C('22.11.2026', o('31.12.2026', '01.01.2024')), ['31.12.2027', '30.09.2027', '31.12.2026', []]);
eq('début 01.01.2024, testé le 15.09.2026', C('15.09.2026', o('31.12.2026', '01.01.2024')), ['31.12.2026', '30.09.2026', null, []]);
eq('début inconnu : incertain', C('22.11.2026', o('31.12.2026', null)), ['31.12.2027', '30.09.2027', '31.12.2026', ['debut']]);
eq('CG annuelles, préavis 1 mois', C('22.11.2026', o('31.12.2026', '01.01.2026', { annuel: true, preavis: 1 })), ['31.12.2026', '30.11.2026', null, ['preavis']]);
eq('échéance 31.03, contrat ancien', C('22.11.2026', o('31.03.2027', '01.04.2010')), ['31.03.2027', '31.12.2026', null, []]);
eq('échéance 29.02.2028 (bissextile)', C('01.11.2027', o('29.02.2028', '01.03.2015')), ['29.02.2028', '30.11.2027', null, []]);
eq('échéance 28.02 (fin de mois) → 29.02.2028', C('01.12.2027', o('28.02.2027', '01.03.2015')), ['28.02.2029', '30.11.2028', '29.02.2028', []]);
eq('sans échéance, début 15.04.2020 → échéance 14.04', C('22.11.2026', o(null, '15.04.2020')), ['14.04.2027', '14.01.2027', null, []]);
eq('ni échéance ni début', C('22.11.2026', o(null, null)), [null, null, null, ['echeance']]);
eq('échéance saisie dans le passé lointain', C('22.11.2026', o('31.12.2019', '01.01.2010')), ['31.12.2027', '30.09.2027', '31.12.2026', []]);
// Calendrier LAMal à horloge figée (pages statiques) : un délai passé n'est jamais donné comme à venir.
const K = (j) => { const c = D.calendrierLamal(p(j)); const g = (x) => x ? [f(x.debut), f(x.dl)] : null; return [g(c.echu), g(c.janvier), g(c.juillet)]; };
eq('29.11.2026 : 30.11 encore possible', K('29.11.2026'), [null, ['01.01.2027', '30.11.2026'], ['01.07.2027', '31.03.2027']]);
eq('30.11.2026 : dernier jour', K('30.11.2026'), [null, ['01.01.2027', '30.11.2026'], ['01.07.2027', '31.03.2027']]);
eq('01.12.2026 : 30.11 échu', K('01.12.2026'), [['01.01.2027', '30.11.2026'], ['01.01.2028', '30.11.2027'], ['01.07.2027', '31.03.2027']]);
eq('24.12.2026', K('24.12.2026'), [['01.01.2027', '30.11.2026'], ['01.01.2028', '30.11.2027'], ['01.07.2027', '31.03.2027']]);
eq('31.12.2026 : encore échu', K('31.12.2026'), [['01.01.2027', '30.11.2026'], ['01.01.2028', '30.11.2027'], ['01.07.2027', '31.03.2027']]);
eq('01.01.2027 : plus d’échu', K('01.01.2027'), [null, ['01.01.2028', '30.11.2027'], ['01.07.2027', '31.03.2027']]);
eq('01.04.2027 : 1er juillet suivant', K('01.04.2027'), [null, ['01.01.2028', '30.11.2027'], ['01.07.2028', '31.03.2028']]);
eq('29.11.2025 (samedi) : réception le vendredi 28', K('29.11.2025'), [['01.01.2026', '28.11.2025'], ['01.01.2027', '30.11.2026'], ['01.07.2026', '31.03.2026']]);
eq('Zurich : 24.12.2026 23:30 UTC = 25.12', f(D.aujourdhuiZurich(new Date('2026-12-24T23:30:00Z'))), '25.12.2026');
eq('Zurich : 30.11.2026 22:59 UTC = 30.11', f(D.aujourdhuiZurich(new Date('2026-11-30T22:59:00Z'))), '30.11.2026');
eq('prochain 30.09 depuis le 24.12.2026', f(D.prochaineDate(p('24.12.2026'), 8, 30)), '30.09.2027');
eq('prochain 30.09 le jour même', f(D.prochaineDate(p('30.09.2027'), 8, 30)), '30.09.2027');

// Textes générés : jamais une date échue présentée comme limite à venir ; la condition du 1er juillet est dite.
const T = await import('../src/lib/delais-textes.ts');
const S = await import('../src/components/site/saison.ts');
for (const l of ['fr', 'en']) {
  const avant = T.textesDelais(p('30.11.2026'), l), apres = T.textesDelais(p('01.12.2026'), l), fin = T.textesDelais(p('31.12.2026'), l), janv = T.textesDelais(p('01.01.2027'), l);
  const tout = (t) => [t.janvier, t.essentiel, t.faq.q, t.faq.a, t.paragraphes, t.accueil.titre, t.accueil.texte, t.accueil.echeance.quoi].join(' | ');
  const limite2026 = l === 'fr' ? /au plus tard le lundi 30 novembre 2026/ : /by Monday 30 November 2026 at the latest/;
  eq(`${l} 30.11 : limite 2026 donnée`, limite2026.test(tout(avant)), true);
  eq(`${l} 01.12 : limite 2026 plus jamais donnée comme à venir`, limite2026.test(tout(apres)), false);
  eq(`${l} 31.12 : idem`, limite2026.test(tout(fin)), false);
  eq(`${l} 01.12 : délai dit passé`, (l === 'fr' ? /a expiré le lundi 30 novembre 2026/ : /passed on Monday 30 November 2026/).test(apres.faq.a), true);
  eq(`${l} 01.12 : prochain 1er juillet avec sa condition`, (l === 'fr' ? /franchise ordinaire \(300 CHF pour un adulte, 0 CHF pour un enfant\) et le modèle standard \(libre choix du médecin, sans modèle alternatif ni bonus\), un changement au 1er juillet 2027.*mercredi 31 mars 2027/ : /ordinary deductible \(CHF 300 for an adult, CHF 0 for a child\) and the standard model \(free choice of doctor, no alternative model or bonus insurance\), a change on 1 July 2027.*Wednesday 31 March 2027/).test(apres.faq.a), true);
  eq(`${l} 01.12 : 1er janvier 2028`, (l === 'fr' ? /1er janvier 2028.*mardi 30 novembre 2027/ : /1 January 2028.*Tuesday 30 November 2027/).test(apres.essentiel), true);
  eq(`${l} 01.12 : échéance de l’accueil = 31.03.2027`, [apres.accueil.echeance.date, apres.accueil.echeance.an], ['31.03', '.2027']);
  eq(`${l} 30.11 : échéance de l’accueil = 30.11.2026`, [avant.accueil.echeance.date, avant.accueil.echeance.an], ['30.11', '.2026']);
  eq(`${l} 01.01.2027 : plus de délai échu`, /expir|passed/.test(tout(janv)), false);
  eq(`${l} jetons sans guillemet droit (YAML)`, Object.values(T.remplacementsDelais(l, p('01.12.2026'))).some((v) => v.includes('"')), false);
}
eq('saison 30.11.2026 : LAMal, 0 jour', S.calculerSaison(p('30.11.2026')), { mode: 'lamal', jours: 0, annee: 2026, dl: { jour: 30, mois: 11 } });
eq('saison 01.12.2026 : 3e pilier', S.calculerSaison(p('01.12.2026')), { mode: 'pilier', annee: 2026 });
eq('saison 31.12.2026 : 3e pilier', S.calculerSaison(p('31.12.2026')), { mode: 'pilier', annee: 2026 });
eq('saison 01.01.2027 : masqué', S.calculerSaison(p('01.01.2027')), { mode: 'masque' });
eq('saison 29.11.2025 (samedi, délai le 28) : masqué', S.calculerSaison(p('29.11.2025')), { mode: 'masque' });
eq('saison 27.11.2025 : réception le 28', S.calculerSaison(p('27.11.2025')), { mode: 'lamal', jours: 1, annee: 2025, dl: { jour: 28, mois: 11 } });
/* Changement au 1er juillet : la condition est la franchise ordinaire (adulte 300 CHF, enfant 0 CHF), jamais « 300 CHF »
   pour tous (art. 94, al. 2, OAMal ; FAQ priminfo). Aucune phrase de src/ ni de content/ ne lie l'échéance de mars, juin ou
   juillet à la seule franchise de 300 CHF. */
{
  const { readdirSync, readFileSync, statSync } = await import('node:fs');
  const { join } = await import('node:path');
  const racine = new URL('..', import.meta.url).pathname;
  const fichiers = [];
  const parcourir = (d) => { for (const e of readdirSync(d)) { const x = join(d, e); if (statSync(x).isDirectory()) parcourir(x); else if (/\.(tsx?|md|mts)$/.test(e)) fichiers.push(x); } };
  parcourir(join(racine, 'src')); parcourir(join(racine, 'content'));
  const echeance = /31 mars|30 juin|1er juillet|31 March|30 June|1 July|semestre|semester/i;
  const trois100 = /franchise (de )?300(\s|\u202f|\u00a0)?(CHF|francs)?(?! pour un adulte)|CHF 300 deductible|deductible of CHF 300/;
  const fautes = [];
  /* La condition s'écrit avec CONDITION_JUILLET (franchise ordinaire et modèle standard), jamais recopiée en partie. */
  const recopiee = /franchise ordinaire|ordinary deductible/;
  for (const fi of fichiers) for (const ph of readFileSync(fi, 'utf8').split(/(?<=[.!?])\s+|\n/)) {
    if (echeance.test(ph) && trois100.test(ph)) fautes.push(`${fi.slice(racine.length)} : ${ph.trim().slice(0, 120)}`);
    if (echeance.test(ph) && recopiee.test(ph) && !fi.endsWith('engines/delais.ts')) fautes.push(`${fi.slice(racine.length)} (condition recopiée) : ${ph.trim().slice(0, 120)}`);
  }
  eq('condition du 1er juillet : franchise ordinaire, jamais « 300 CHF » pour tous', fautes, []);
  for (const l of ['fr', 'en']) eq(`${l} CONDITION_JUILLET : adulte 300, enfant 0`, /300 CHF[^)]*0 CHF|CHF 300[^)]*CHF 0/.test(D.CONDITION_JUILLET[l].avec), true);
}
/* Jour de référence côté navigateur : celui de Zurich. À 23 h 30 UTC le 30 novembre, Zurich est déjà le 1er décembre. */
{
  const minuit = new Date(Date.UTC(2026, 10, 30, 23, 30));
  eq('isoZurich 30.11 23:30 UTC = 01.12', D.isoZurich(minuit), '2026-12-01');
  eq('saison 30.11 23:30 UTC : déjà le 3e pilier', S.calculerSaison(D.aujourdhuiZurich(minuit)).mode, 'pilier');
  const { readdirSync, readFileSync, statSync } = await import('node:fs');
  const { join } = await import('node:path');
  const racine = new URL('..', import.meta.url).pathname;
  const fautes = [];
  const parcourir = (d) => { for (const e of readdirSync(d)) { const x = join(d, e); if (statSync(x).isDirectory()) parcourir(x); else if (/\.tsx?$/.test(e)) { const src = readFileSync(x, 'utf8');
    for (const m of src.matchAll(/setToday\(d0\(new Date\(\)\)\)|calculerSaison\(new Date\(\)\)|new Date\(\)\.toISOString\(\)\.slice\(0, 10\)/g)) fautes.push(`${x.slice(racine.length)} : ${m[0]}`); } } };
  parcourir(join(racine, 'src'));
  eq('dates des calculateurs : jour de Zurich, jamais la date locale ou UTC', fautes, []);
}
/* Date de changement des textes de délais (dateModified des pages qui les reprennent) : le jour même où le texte change. */
{
  const { changementDelais, remplacementsDelais } = await import('../src/lib/delais-textes.ts');
  const txt = (d: Date) => JSON.stringify(remplacementsDelais('fr', d));
  eq('changement des délais au 25.12.2026 : lendemain du 30.11.2026', changementDelais(new Date(2026, 11, 25)), '2026-12-01');
  for (const d of [new Date(2026, 11, 25), new Date(2027, 3, 10), new Date(2027, 6, 2)]) {
    const c = changementDelais(d);
    const [y, m, j] = c.split('-').map(Number);
    eq(`changement ${c} : texte identique jusqu'au ${d.toISOString().slice(0, 10)}`, txt(new Date(y, m - 1, j)), txt(d));
    eq(`changement ${c} : texte différent la veille`, txt(new Date(y, m - 1, j - 1)) !== txt(d), true);
  }
}
/* Par fragment : une page qui ne reprend que {{LAMAL_JANVIER}} ne change pas de date au 1er avril (autre fragment). */
{
  const { changementDelais } = await import('../src/lib/delais-textes.ts');
  eq('fragment janvier au 15.04.2027 : daté du 01.01.2027', changementDelais(new Date(2027, 3, 15), 'fr', ['{{LAMAL_JANVIER}}']), '2027-01-01');
  eq('tous les fragments au 15.04.2027 : 01.04.2027', changementDelais(new Date(2027, 3, 15)), '2027-04-01');
}
console.log(`${n - ko}/${n} tests réussis`); process.exit(ko ? 1 : 0);
