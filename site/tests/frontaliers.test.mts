/* node mockups/tests/frontaliers.test.js
   Aucun exemple chiffré officiel n'existe (l'Urssaf publie seulement la formule) : les cas FR appliquent la formule Urssaf. */
import assert from 'node:assert';
import * as F from '../src/lib/engines/frontaliers.ts';
import data from '../src/data/primes-eu-fr-2027.json' with { type: 'json' };
let n = 0; const t = (nom, fn) => { fn(); n++; };

t('60 000 € en 2027', () => assert.strictEqual(F.cotisationFR(60000, 2027).cotisation, 3822));
t('sous l’abattement', () => assert.strictEqual(F.cotisationFR(12000, 2027).cotisation, 0));
t('égal à l’abattement', () => assert.strictEqual(F.cotisationFR(12225, 2027).cotisation, 0));
t('100 000 €', () => assert.strictEqual(F.cotisationFR(100000, 2027).cotisation, 7022));
t('40 000 € (un conjoint frontalier)', () => assert.strictEqual(F.cotisationFR(40000, 2027).cotisation, 2222));
t('prorata 184 jours', () => assert.strictEqual(F.cotisationFR(60000, 2027, { jours: 184 }).cotisation, 1927));
t('taxation d’office 2027', () => assert.strictEqual(F.cotisationFR(0, 2027, { office: true }).cotisation, 18582));
t('2026 sur 58 000 €', () => assert.strictEqual(F.cotisationFR(58000, 2026).cotisation, 3679));
t('déclaration tardive +10 %', () => assert.strictEqual(F.cotisationFR(60000, 2027, { tardif: true }).cotisation, 4302));
t('abattement 2027', () => assert.strictEqual(F.cotisationFR(1, 2027).abattement, 12225));
t('2027 marqué provisoire', () => assert.ok(F.cotisationFR(1, 2027).provisoire.length > 0));
t('année inconnue refusée', () => assert.throws(() => F.cotisationFR(1, 2030)));

t('classes d’âge 2027', () => {
  assert.strictEqual(F.classe(2009, 2027), 'enfant');
  assert.strictEqual(F.classe(2008, 2027), 'jeune');
  assert.strictEqual(F.classe(2002, 2027), 'jeune');
  assert.strictEqual(F.classe(2001, 2027), 'adulte');
});

t('données : 13 assureurs, fourchettes OFSP', () => {
  assert.strictEqual(data.assureurs.length, 13);
  const r = F.lamalFoyer(data, [{ classe: 'adulte', accident: false }]);
  assert.strictEqual(r.min, 209.3); assert.strictEqual(r.max, 823.1); assert.strictEqual(r.mediane, 489.3);
  const a = F.lamalFoyer(data, [{ classe: 'adulte', accident: true }]);
  assert.strictEqual(a.min, 225); assert.strictEqual(a.mediane, 515); assert.strictEqual(a.max, 885);
});
t('liste complète et triée', () => {
  const r = F.lamalFoyer(data, [{ classe: 'adulte', accident: false }, { classe: 'enfant', accident: true }]);
  assert.strictEqual(r.liste.length, 13);
  for (let i = 1; i < 13; i++) assert.ok(r.liste[i].mensuel >= r.liste[i - 1].mensuel);
});
t('foyer : même assureur pour toute la famille', () => {
  const css = data.assureurs.find(a => a.no === 8);
  const r = F.lamalFoyer(data, [{ classe: 'adulte', accident: false }, { classe: 'adulte', accident: true }, { classe: 'enfant', accident: true }]);
  const ligne = r.liste.find(x => x.no === 8);
  assert.strictEqual(ligne.mensuel, Math.round((css.adulte.sans + css.adulte.avec + css.enfant.avec) * 100) / 100);
});
const base = (cj, enfants) => ({ annee: 2027, tauxEurChf: 0.93, frontalier: { naissance: 1985, assiette: 60000 }, conjoint: cj, enfants: enfants || [] });
t('foyer complet : conjoint sans activité + 2 enfants = 4 primes (cas GPT)', () => {
  const c = F.comparer(data, base({ statut: 'sans', naissance: 1987 }, [2015, 2018]));
  assert.strictEqual(c.assuresCH.length, 4);
  assert.strictEqual(Math.round(c.lamal.min * 12), 6452);   // Helsana : 209,30 + 225,00 + 2 × 51,70
  assert.strictEqual(Math.round(c.lamal.max * 12), 26857);  // KPT
  assert.strictEqual(c.lamal.liste[0].nom, 'Helsana');
  assert.strictEqual(c.france.eur, 3822);                    // proches rattachés sans cotisation
  assert.deepStrictEqual(c.assuresCH.map(p => p.accident), [false, true, true, true]);
});
t('conjoint qui travaille en France : enfants côté français, LAMal = frontalier seul', () => {
  const c = F.comparer(data, base({ statut: 'france', naissance: 1987 }, [2015, 2018]));
  assert.strictEqual(c.assuresCH.length, 1);
  assert.strictEqual(c.horsChoix.length, 3);
  assert.strictEqual(c.lamal.min, 209.3);
  assert.strictEqual(c.france.eur, 3822);
});
t('sans conjoint, 2 enfants : 3 primes', () => {
  const c = F.comparer(data, base({ statut: 'aucun' }, [2015, 2018]));
  assert.strictEqual(c.assuresCH.length, 3);
  assert.strictEqual(Math.round(c.lamal.min * 12), 3752);
});
t('deux frontaliers : deux cotisations, deux primes sans accident', () => {
  const c = F.comparer(data, base({ statut: 'suisse', naissance: 1986, assiette: 40000 }, []));
  assert.strictEqual(c.france.eur, 3822 + 2222);
  assert.deepStrictEqual(c.assuresCH.map(p => p.accident), [false, false]);
});
t('moins de 8 h : prime avec accident', () => {
  const b = base({ statut: 'aucun' }); b.frontalier.moinsDe8h = true;
  assert.strictEqual(F.comparer(data, b).lamal.min, 225);
});
t('jeune adulte (19-25) et enfant de 19 ans en formation', () => {
  const b = base({ statut: 'aucun' }, [2008]); b.frontalier.naissance = 2003;
  const c = F.comparer(data, b);
  assert.deepStrictEqual(c.assuresCH.map(p => p.classe), ['jeune', 'jeune']);
});
t('aucune personne ajoutée ni oubliée', () => {
  for (const st of ['aucun', 'sans', 'france', 'suisse']) {
    const c = F.comparer(data, base({ statut: st, naissance: 1987, assiette: 1 }, [2015]));
    const attendu = 1 + (st === 'aucun' ? 0 : 1) + 1;
    assert.strictEqual(c.membres.length, attendu, st);
    assert.strictEqual(c.assuresCH.length + c.horsChoix.length, attendu, st);
  }
});
// Cas de test officiels du simulateur public Urssaf (betagouv/mon-entreprise, contextes/frontalier-suisse/domaine/cotisation.test.ts)
t('Urssaf officiel : exemple PASS 2018, 45 000 + 10 000 € → 3 605 €', () => assert.strictEqual(F.cotisationFR(55000, 2018).cotisation, 3605));
t('Urssaf officiel : 2026, base 42 985 €, 3 439 €/an, 287 €/mois', () => {
  const r = F.cotisationFR(45000 + 10000, 2026);
  assert.strictEqual(r.base - r.abattement, 42985); assert.strictEqual(r.annuelle, 3439); assert.strictEqual(r.mensuelle, 287);
});
t('Urssaf officiel : affiliation au 01.05.2026 (245 jours) → 2 308 €', () => assert.strictEqual(F.cotisationFR(55000, 2026, { jours: 245 }).cotisation, 2308));
t('Urssaf officiel : fin au 30.09.2026 (273 jours) → 2 572 €', () => assert.strictEqual(F.cotisationFR(55000, 2026, { jours: 273 }).cotisation, 2572));
t('Urssaf officiel : 5 000 € → 0', () => assert.strictEqual(F.cotisationFR(5000, 2026).cotisation, 0));
t('salaires + autres revenus additionnés', () => {
  const c = F.comparer(data, { annee: 2027, tauxEurChf: 1, frontalier: { naissance: 1985, assiette: 80000, autres: 10000 }, conjoint: { statut: 'aucun' }, enfants: [] });
  assert.strictEqual(c.france.eur, Math.round((90000 - 12225) * 0.08));
});

// Foyer décrit personne par personne (simulateur depuis le 23.11.2026)
const P = (personnes) => F.comparerFoyer(data, { annee: 2027, tauxEurChf: 0.93, personnes });
t('personne seule : une cotisation, une prime sans accident', () => {
  const c = P([{ naissance: 1990, revenu: 60000 }]);
  assert.strictEqual(c.france.eur, 3822); assert.strictEqual(c.assuresCH.length, 1);
  assert.strictEqual(c.assuresCH[0].accident, false); assert.strictEqual(c.lamal.min, 209.3);
  assert.strictEqual(c.france.mensuelEur, 319); assert.strictEqual(c.france.chf, Math.round(3822 * 0.93));
});
t('même résultat que l’ancienne saisie (conjoint sans activité, 2 enfants)', () => {
  const a = P([{ naissance: 1985, revenu: 60000 }, { naissance: 1987, situation: 'sans' }, { naissance: 2015, enfant: true }, { naissance: 2018, enfant: true }]);
  const b = F.comparer(data, base({ statut: 'sans', naissance: 1987 }, [2015, 2018]));
  assert.deepStrictEqual(a.lamal, b.lamal); assert.strictEqual(a.france.eur, b.france.eur);
});
t('adulte qui travaille en France : enfants côté français', () => {
  const c = P([{ naissance: 1985, revenu: 60000 }, { naissance: 2016, enfant: true }, { naissance: 1987, situation: 'france' }]);
  assert.deepStrictEqual(c.horsChoix.map((m) => m.qui), ['Enfant 1', 'Adulte 2']);
  assert.strictEqual(c.assuresCH.length, 1);
});
t('trois adultes : deux frontaliers et un adulte sans activité', () => {
  const c = P([{ naissance: 1980, revenu: 60000 }, { naissance: 1982, situation: 'suisse', revenu: 40000, moinsDe8h: true }, { naissance: 2004, situation: 'sans' }]);
  assert.strictEqual(c.france.eur, 3822 + 2222);
  assert.deepStrictEqual(c.assuresCH.map((m) => [m.qui, m.classe, m.accident]), [['Vous', 'adulte', false], ['Adulte 2', 'adulte', true], ['Adulte 3', 'jeune', true]]);
});
t('autre cas : compté nulle part, signalé', () => {
  const c = P([{ naissance: 1985, revenu: 60000 }, { naissance: 1960, situation: 'autre' }, { naissance: 2016, enfant: true }]);
  assert.strictEqual(c.horsCalcul.length, 1); assert.strictEqual(c.assuresCH.length, 2); assert.strictEqual(c.horsChoix.length, 0);
});
t('revenu négatif ramené à zéro, enfant de 19 ans au tarif jeune', () => {
  const c = P([{ naissance: 1985, revenu: -5 }, { naissance: 2008, enfant: true }]);
  assert.strictEqual(c.france.eur, 0); assert.strictEqual(c.assuresCH[1].classe, 'jeune');
});
// Saisie complète exigée (simulateur) : un revenu vide n'est pas un zéro, un taux vide n'est pas 1, pas de verdict avant.
const S = (o) => ({ id: 1, enfant: false, naissance: '1985', situation: 'suisse', revenu: '60000', moinsDe8h: false, ...o });
const V = (ps, tx = '0.93') => F.validerSaisie(ps, tx, 2027);
t('deux frontaliers à 60 000 € : second revenu vide → aucun résultat', () => {
  const v = V([S({}), S({ id: 2, naissance: '1986', revenu: '' })]);
  assert.strictEqual(v.foyer, null);
  assert.deepStrictEqual(v.manques, [{ id: 2, champ: 'revenu' }]);
  const complet = V([S({}), S({ id: 2, naissance: '1986' })]);
  assert.strictEqual(F.comparerFoyer(data, complet.foyer).france.eur, 3822 * 2);
});
t('revenu 0 déclaré : accepté, cotisation nulle', () => {
  const v = V([S({ revenu: '0' })]);
  assert.ok(v.foyer); assert.strictEqual(F.comparerFoyer(data, v.foyer).france.eur, 0);
});
t('revenu avec espaces et apostrophes', () => {
  assert.strictEqual(F.lireMontant("60 000"), 60000); assert.strictEqual(F.lireMontant("60'000"), 60000);
  assert.strictEqual(F.lireMontant(''), null); assert.strictEqual(F.lireMontant(' '), null); assert.strictEqual(F.lireMontant('abc'), null);
  /* Saisie réelle (filtre de frappe puis lecture) : les décimales ne sont jamais collées aux francs. */
  const saisie = (x: string) => F.lireMontant(x);
  /* Saisie jugée entière : un long préfixe valide suivi de « + 500 » est refusé, jamais tronqué en montant valide. */
  for (const x of ['12345678901234567890 + 500', "123'456'789'012'345'678 + 500", '1234567890123456789012345.5 + 1']) assert.strictEqual(saisie(x), null, x);
  assert.strictEqual(F.lireTaux('0.9351 + 1'), null);
  assert.strictEqual(saisie('30000,50'), 30000.5); assert.strictEqual(saisie('30000.50'), 30000.5);
  assert.strictEqual(saisie("30'000.50"), 30000.5); assert.strictEqual(saisie('30’000,5'), 30000.5); assert.strictEqual(saisie('30 000,50'), 30000.5);
  assert.strictEqual(saisie('55000'), 55000); assert.strictEqual(saisie(' 55000 '), 55000);
  /* Formats non admis : refusés tels quels, jamais des chiffres recollés. */
  for (const x of ['CHF 55000', '60.000', '1,234,567', '30000,', '30000-50', '30 000 + 500', '3 0000', '30000,505', '-500', '5e4', '30’00'])
    assert.strictEqual(saisie(x), null, x);
  /* Taux de change : règle propre, jusqu'à quatre décimales, 0,5 à 2. */
  for (const [x, v] of [['0.93', 0.93], ['0,935', 0.935], ['1.025', 1.025], ['0.9351', 0.9351], ['1', 1]] as const) assert.strictEqual(F.lireTaux(x), v, x);
  for (const x of ['0.4', '2.5', '0.93512', '0..9', '0,9-3', '']) assert.strictEqual(F.lireTaux(x), null, x);
});
t('taux de change vide ou invalide : jamais 1, aucun résultat', () => {
  for (const tx of ['', '.', '0', '0.0', '15', 'x']) {
    const v = V([S({})], tx);
    assert.strictEqual(v.foyer, null, tx);
    assert.deepStrictEqual(v.manques, [{ id: null, champ: 'taux' }], tx);
  }
  assert.strictEqual(V([S({})], '0,93').foyer.tauxEurChf, 0.93);
});
t('années incomplètes ou hors bornes : personne signalée, pas omise', () => {
  const v = V([S({}), S({ id: 2, enfant: true, naissance: '201', revenu: '' }), S({ id: 3, situation: 'sans', naissance: '', revenu: '' })]);
  assert.strictEqual(v.foyer, null);
  assert.deepStrictEqual(v.manques, [{ id: 2, champ: 'naissance' }, { id: 3, champ: 'naissance' }]);
  assert.deepStrictEqual(V([S({ naissance: '2030' })]).manques, [{ id: 1, champ: 'naissance' }]);
});
t('proches sans activité et enfants : pas de revenu demandé', () => {
  const v = V([S({}), S({ id: 2, situation: 'sans', naissance: '1987', revenu: '' }), S({ id: 3, enfant: true, naissance: '2016', revenu: '' })]);
  assert.ok(v.foyer); assert.strictEqual(F.comparerFoyer(data, v.foyer).assuresCH.length, 3);
});
t('moteur : revenu manquant ou taux invalide refusés', () => {
  assert.throws(() => F.comparerFoyer(data, { annee: 2027, tauxEurChf: 0.93, personnes: [{ naissance: 1985 }] }));
  assert.throws(() => F.comparerFoyer(data, { annee: 2027, tauxEurChf: 0.93, personnes: [{ naissance: 1985, revenu: 60000 }, { naissance: 1986, situation: 'suisse' }] }));
  assert.throws(() => F.comparerFoyer(data, { annee: 2027, tauxEurChf: 0, personnes: [{ naissance: 1985, revenu: 60000 }] }));
});
console.log(n + ' tests OK');
