/* node --no-warnings tests/donnees.test.mts
   Pages de données : statistiques, économie d'impôt 3a par commune (contrôlée sur le calculateur de l'AFC,
   fixtures/estv-communes-3a-2026.json), primes 2027 par région de prime, historique des taux 3a. */
import assert from "node:assert";
import fs from "node:fs";
import * as S from "../src/lib/engines/statistiques.ts";
import * as I from "../src/lib/engines/impot3a.ts";
import * as C from "../src/lib/engines/communes-3a.ts";
import * as R from "../src/lib/engines/regions-primes.ts";
import * as P from "../src/lib/engines/primes.ts";
import * as Hist from "../src/lib/engines/historique-3a.ts";
import * as Fr from "../src/lib/engines/frais3a.ts";
import * as R3 from "../src/lib/engines/releves-3a.ts";

let n = 0;
const t = (nom: string, fn: () => void) => {
  try { fn(); n++; } catch (e) { console.error("ÉCHEC", nom); throw e; }
};
const proche = (a: number, b: number, tol: number, quoi: string) =>
  assert.ok(Math.abs(a - b) <= tol, `${quoi} : ${a} au lieu de ${b} (écart ${(a - b).toFixed(2)})`);
const lire = (f: string) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), "utf8"));

t("quantiles par interpolation linéaire (QUARTILE.INCLUS)", () => {
  const v = [1, 2, 3, 4, 5, 6, 7, 8];
  assert.strictEqual(S.mediane(v), 4.5);
  assert.strictEqual(S.quantile(v, 0.25), 2.75);
  assert.strictEqual(S.quantile(v, 0.75), 6.25);
  assert.strictEqual(S.mediane([3, 1, 2]), 2);
  assert.deepStrictEqual(S.resume([5]), { n: 1, min: 5, q1: 5, mediane: 5, q3: 5, max: 5, moyenne: 5 });
  assert.strictEqual(S.csv(["a", "b"], [["x,y", 1], ['dit "oui"', null]]), 'a,b\n"x,y",1\n"dit ""oui""",\n');
});

/* Calculateur de l'AFC, profil type des pages (personne seule, 80 000 CHF, versement 7 258 CHF) : pour chaque canton
   la commune où l'économie est la plus forte, la plus faible, celle de la médiane et le chef-lieu. L'AFC arrondit au
   franc ; à Fribourg elle interpole le barème (5 CHF au plus par impôt, voir impot3a.test.mts). */
const AFC = lire("./fixtures/estv-communes-3a-2026.json");
t(`économie 3a par commune : ${AFC.lignes.length} communes contrôlées sur le calculateur de l'AFC`, () => {
  assert.ok(AFC.lignes.length >= 20);
  for (const l of AFC.lignes) {
    const tab = C.table(l.canton);
    const ligne = tab.lignes.find((x) => x.bfs === l.bfs);
    assert.ok(ligne, `${l.commune} absente de la table`);
    const tol = l.canton === "FR" ? 5 : 1.5;
    const cerneux = l.commune === "Le Cerneux-Péquignot"; // AFC 75 %, liste officielle NE 2026 : 72 %
    for (const [quoi, revenu, ref] of [["avant", l.revenu, l.avant], ["après", l.revenu - l.versement, l.apres]] as const) {
      const r = I.impotRevenu({ canton: l.canton, commune: l.commune, etat: "seul", enfants: 0, revenu });
      proche(r.ifd, ref.ifd, 1.5, `${l.canton} ${l.commune} ${quoi} IFD`);
      proche(r.cantonal, ref.cantonal, tol, `${l.canton} ${l.commune} ${quoi} cantonal`);
      if (!cerneux) proche(r.communal, ref.communal, tol, `${l.canton} ${l.commune} ${quoi} communal`);
    }
    const ecoAfc = l.avant.ifd + l.avant.cantonal + l.avant.communal - (l.apres.ifd + l.apres.cantonal + l.apres.communal);
    if (!cerneux) proche(ligne.economie, ecoAfc, 2 * tol, `${l.canton} ${l.commune} économie`);
  }
});

t("économie 3a par commune : toutes les communes, triées, bornes cohérentes", () => {
  for (const c of I.CANTONS) {
    const tab = C.table(c);
    assert.strictEqual(tab.lignes.length, I.COMMUNES[c].length, c);
    for (let i = 1; i < tab.lignes.length; i++) assert.ok(tab.lignes[i - 1].economie >= tab.lignes[i].economie, `${c} tri`);
    assert.ok(tab.min.economie <= tab.mediane && tab.mediane <= tab.max.economie, `${c} médiane`);
    for (const l of tab.lignes) {
      proche(l.economie, l.avant - l.apres, 0.06, `${c} ${l.commune} économie = avant - après`);
      proche(l.economie, l.economieIfd + l.economieCantonCommune, 0.06, `${c} ${l.commune} composantes`);
      assert.strictEqual(l.economieIfd, tab.max.economieIfd, `${c} ${l.commune} : l'IFD ne dépend pas de la commune`);
    }
  }
  assert.strictEqual(C.PROFIL_TYPE.versement, I.PLAFONDS["2026"].avecLPP);
});

t("économie 3a par commune : ex æquo nommés dans les listes du tableau", () => {
  for (const c of I.CANTONS) {
    const tab = C.table(c);
    assert.ok(tab.exAequoMax.includes(tab.max.commune), `${c} : max dans exAequoMax`);
    assert.ok(tab.exAequoMin.includes(tab.min.commune), `${c} : min dans exAequoMin`);
    for (const n of tab.exAequoMax) {
      const l = tab.lignes.find((x) => x.commune === n)!;
      assert.strictEqual(l.economie, tab.max.economie, `${c} ex æquo max ${n}`);
    }
    for (const n of tab.exAequoMin) {
      const l = tab.lignes.find((x) => x.commune === n)!;
      assert.strictEqual(l.economie, tab.min.economie, `${c} ex æquo min ${n}`);
    }
  }
  // Cas documenté : Avully et Chancy partagent le maximum à Genève, Cologny et Genthod le minimum.
  assert.deepStrictEqual(C.table("GE").exAequoMax, ["Avully", "Chancy"]);
  assert.deepStrictEqual(C.table("GE").exAequoMin, ["Cologny", "Genthod"]);
});

t("régions de primes 2027 : dix régions dans les cantons couverts", () => {
  assert.deepStrictEqual(R.REGIONS.map((r) => r.cle), ["ge-0", "vd-1", "vd-2", "vs-1", "vs-2", "fr-1", "fr-2", "ne-0", "ju-0", "be-2"]);
  const npa: P.IndexNpa = lire("../public/data/primes-2027/npa.json");
  for (const r of R.REGIONS) {
    assert.deepStrictEqual(P.regionsNpa(npa, r.npa).map((x) => [x.canton, x.region]), [[r.canton, r.region]], `${r.cle} NPA ${r.npa}`);
    assert.ok(r.population > 40000, `${r.cle} population`);
    assert.ok(r.communes.length >= 24, `${r.cle} communes`);
    for (const p of r.profils) {
      assert.ok(p.n >= 100, `${r.cle} ${p.id} : ${p.n} offres`);
      assert.ok(p.min <= p.q1 && p.q1 <= p.mediane && p.mediane <= p.q3 && p.q3 <= p.max, `${r.cle} ${p.id} ordre`);
      const o = P.offres(R.DONNEES_CANTONS[r.canton], { region: r.region, classe: p.classe, franchise: p.franchise, accident: p.accident });
      assert.strictEqual(p.min, o.min);
      assert.strictEqual(p.max, o.max);
      assert.strictEqual(p.n, o.total);
    }
  }
  assert.strictEqual(R.REGIONS.find((r) => r.cle === "be-2")!.communes.length, 39); // Jura bernois seulement
});

t("régions : valeurs relevées sur le résumé du comparateur (chef-lieu, adulte, franchise 300, avec accident)", () => {
  const resume = lire("../src/data/primes-2027-resume.json");
  for (const c of resume.cantons) {
    const r = R.REGIONS.find((x) => x.canton === c.canton && x.region === c.region)!;
    const p = r.profils.find((x) => x.id === "a300a")!;
    assert.strictEqual(Math.round(p.min * 100), c.profils[0].premiere, `${r.cle} première offre`);
    assert.strictEqual(p.n, c.nombre, `${r.cle} nombre d'offres`);
  }
  assert.strictEqual(R.hashComparateur(R.REGIONS[0], R.PROFILS[0]), "#lieu=GE.0&q=Gen%C3%A8ve&p=1990.300.1"); // région et nom du chef-lieu, jamais de NPA : P.ecrireHashProfil
});

t("historique des taux 3a : relevés datés, 17 comptes, notes BNS encadrées par des relevés", () => {
  const h = lire("../src/data/taux-3a-historique.json");
  const dates = h.releves.map((r: { date: string }) => r.date);
  assert.ok(dates.length >= 2);
  assert.deepStrictEqual([...dates].sort(), dates);
  assert.strictEqual(new Set(dates).size, dates.length);
  for (const r of h.releves) {
    assert.match(r.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(r.comptes.length >= 15, r.date);
    for (const c of r.comptes) assert.ok(typeof c.taux === "number" && c.taux >= 0 && c.taux < 5, `${r.date} ${c.id}`);
  }
  for (const note of h.notes_bns) {
    assert.ok(dates.includes(note.avant) && dates.includes(note.apres), `note ${note.date} : relevés absents`);
    assert.ok(note.avant < note.date && note.date <= note.apres, `note ${note.date} : relevés hors encadrement`);
  }
  const actuel = lire("../src/data/taux-3a.json");
  const dernier = h.releves.find((r: { date: string }) => r.date === actuel.releve_le);
  assert.ok(dernier, "le relevé de taux-3a.json est dans l'historique");
  for (const c of actuel.comptes) assert.strictEqual(dernier.comptes.find((x: { id: string }) => x.id === c.id)?.taux, c.taux, c.id);
});


/* Frais du 3e pilier : données sourcées, tri neutre (critère affiché), formats */
t("frais 3a : chaque compte a ses frais, chaque source est datée", () => {
  const frais = JSON.parse(fs.readFileSync("src/data/frais-3a.json", "utf8"));
  const taux = JSON.parse(fs.readFileSync("src/data/taux-3a.json", "utf8"));
  for (const c of taux.comptes) assert.ok(frais.comptes[c.id], `frais du compte ${c.id}`);
  for (const [id, f] of Object.entries(frais.comptes) as [string, Record<string, unknown>][]) {
    assert.match(String(f.url), /^https:\/\//, id); assert.match(String(f.lu_le), /^\d{4}-\d{2}-\d{2}$/, id);
    assert.ok((f.temoins as string[]).length > 0, id);
  }
  for (const t of frais.titres) {
    assert.match(t.url, /^https:\/\//, t.id); assert.ok(t.temoins.length > 0, t.id);
    assert.ok(!("rendement" in t), "aucun rendement");
    if (t.cout_complet) assert.ok(t.cout_min_pct !== null && t.cout_max_pct !== null && t.cout_min_pct <= t.cout_max_pct, t.id);
  }
});
t("frais 3a : tri par coût publié le plus haut, offres incomplètes à la fin par nom", () => {
  const b = { produit: "", nom_complet: "", cout_fr: "", cout_en: "", actions_min_pct: null, actions_max_pct: null, minimum_chf: null, taux_liquidites_pct: null, autres_fr: "", autres_en: "", url: "", lu_le: "" };
  const l = Fr.trierTitres([
    { ...b, id: "z", fournisseur: "Zeta", cout_min_pct: null, cout_max_pct: null, cout_complet: false },
    { ...b, id: "c", fournisseur: "Gamma", cout_min_pct: 0.2, cout_max_pct: 0.5, cout_complet: true },
    { ...b, id: "a", fournisseur: "Alpha", cout_min_pct: 0.4, cout_max_pct: 0.4, cout_complet: true },
    { ...b, id: "i", fournisseur: "Beta", cout_min_pct: 0.1, cout_max_pct: 0.1, cout_complet: false },
    { ...b, id: "d", fournisseur: "Delta", cout_min_pct: 0.1, cout_max_pct: 0.5, cout_complet: true },
  ]);
  assert.deepStrictEqual(l.map((x) => x.id), ["a", "d", "c", "i", "z"]);
});
t("frais 3a : formats", () => {
  assert.strictEqual(Fr.fourchette({ cout_min_pct: 0.39, cout_max_pct: 0.41 }), "0,39 à 0,41\u202F%");
  assert.strictEqual(Fr.fourchette({ cout_min_pct: 0.5, cout_max_pct: 0.5 }, true), "0.50%");
  assert.strictEqual(Fr.fourchette({ cout_min_pct: null, cout_max_pct: null }), null);
  assert.strictEqual(Fr.partActions({ actions_min_pct: 5, actions_max_pct: 99 }), "5 à 99\u202F%");
  assert.strictEqual(Fr.partActions({ actions_min_pct: null, actions_max_pct: 97 }, true), "up to 97%");
  assert.strictEqual(Fr.resumeFraisCompte({ tenue_chf: 0, transfert_chf: 50, note_fr: "", note_en: "", url: "", lu_le: "" }), "Tenue de compte gratuite, transfert ou clôture 50\u00A0CHF.");
  assert.strictEqual(Fr.resumeFraisCompte({ tenue_chf: null, transfert_chf: null, note_fr: "", note_en: "", url: "", lu_le: "" }, true), "Account fee not published, transfer fee not published.");
});

/* Fraîcheur des taux 3a : la date affichée est celle du dernier relevé du lundi (historique), pas celle du premier relevé ;
   les taux affichés sont ceux de ce dernier relevé ; un taux inchangé est dit inchangé depuis le premier relevé. */
t("relevés 3a : dernier contrôle, date par banque, changements tirés de l'historique", () => {
  const e = R3.etatReleves([
    { date: "2026-01-05", comptes: [{ id: "a", taux: 0.5 }, { id: "b", taux: 0.2 }] },
    { date: "2026-01-12", comptes: [{ id: "a", taux: 0.5 }, { id: "b", taux: 0.3 }] },
    { date: "2026-01-19", comptes: [{ id: "a", taux: 0.5, lu_le: "2026-01-12" }, { id: "b", taux: 0.3 }] },
  ]);
  assert.strictEqual(e.dernier, "2026-01-19");
  assert.strictEqual(e.premier, "2026-01-05");
  assert.deepStrictEqual(e.comptes.a, { taux: 0.5, verifie_le: "2026-01-12", depuis: "2026-01-05", change: false });
  assert.deepStrictEqual(e.comptes.b, { taux: 0.3, verifie_le: "2026-01-19", depuis: "2026-01-12", change: true });
  assert.strictEqual(e.dernierChangement, "2026-01-12");
  assert.strictEqual(R3.etatReleves([{ date: "2026-01-05", comptes: [{ id: "a", taux: 1 }] }, { date: "2026-01-12", comptes: [{ id: "a", taux: 1 }] }]).dernierChangement, null);
  const h = lire("../src/data/taux-3a-historique.json");
  const reel = R3.etatReleves(h.releves);
  assert.strictEqual(reel.dernier, h.releves.map((r: { date: string }) => r.date).sort().pop());
  const actuel = lire("../src/data/taux-3a.json");
  assert.ok(actuel.releve_le <= reel.dernier, "taux-3a.json plus récent que l'historique");
  for (const c of actuel.comptes) assert.strictEqual(reel.comptes[c.id]?.taux, c.taux, `${c.id} : taux affiché ≠ dernier relevé de l'historique`);
});

/* Résumé des frais de sortie : il ne nomme que ce que le tarif cité nomme (extrait relevé). Un tarif qui ne parle que de
   clôture ne devient pas « transfert ou clôture », un tarif qui ne parle que de transfert non plus. */
t("frais 3a : le résumé des frais de sortie suit le libellé du tarif", () => {
  const frais = lire("../src/data/frais-3a.json");
  for (const [id, f] of Object.entries(frais.comptes) as [string, Fr.FraisCompte & { extrait: string }][]) {
    if (f.transfert_chf === null) continue;
    const transfert = /transf/i.test(f.extrait), cloture = /cl[ôo]ture|lib[ée]ration|saldierung|aufl[öo]sung|r[ée]siliation|retrait|solde de compte/i.test(f.extrait);
    /* Chaque frais chiffré (gratuit compris) dit ce que le tarif nomme, sauf si le tarif nomme les deux. */
    if (!(transfert && cloture)) assert.ok(f.sortie, `${id} : frais de sortie ${f.transfert_chf} CHF sans « sortie » alors que le tarif ne nomme pas transfert et clôture`);
    for (const en of [false, true]) {
      const r = Fr.resumeFraisCompte(f, en);
      if (f.transfert_chf === 0 && !transfert) assert.ok(!/transfert (?:ou clôture )?gratuit|free transfer/i.test(r), `${id} : « ${r} » dit le transfert gratuit sans que le tarif le dise`);
      if (!transfert) assert.ok(!/transfert \d|transfert ou|transfer \w*\s*(CHF|or)|or closure/i.test(r) || /non nommé|not named/.test(r), `${id} : « ${r} » nomme un transfert absent du tarif`);
      if (!cloture) assert.ok(!/cl[ôo]ture|closure/i.test(r), `${id} : « ${r} » nomme une clôture absente du tarif`);
      if (f.gratuit_retraite) assert.ok(/retraite|retirement/.test(r), `${id} : exception de la retraite absente du résumé`);
    }
  }
  assert.strictEqual(Fr.resumeFraisCompte({ tenue_chf: 0, transfert_chf: 0, sortie: "cloture", note_fr: "", note_en: "", url: "", lu_le: "" }), "Tenue de compte gratuite, clôture gratuite, transfert non nommé au tarif.");
  assert.strictEqual(Fr.resumeFraisCompte({ tenue_chf: 0, transfert_chf: 0, sortie: "cloture", note_fr: "", note_en: "", url: "", lu_le: "" }, true), "Free account, free closure, transfer not named in the price list.");
  assert.strictEqual(Fr.resumeFraisCompte({ tenue_chf: 0, transfert_chf: 120, sortie: "cloture", gratuit_retraite: true, note_fr: "", note_en: "", url: "", lu_le: "" }), "Tenue de compte gratuite, clôture 120\u00A0CHF (gratuite à l’âge de la retraite), transfert non nommé au tarif.");
});

t("CSV taux 3a : colonne statut distingue verifie et repris", () => {
  const csv = Hist.csvHistorique();
  assert.ok(csv.startsWith("date_releve,id_compte,banque,taux_pct,taux_valable_des,statut,lu_le\n"), "en-tête avec statut");
  const h = lire("../src/data/taux-3a-historique.json");
  const repris = h.releves.flatMap((r: { date: string; comptes: { id: string; lu_le?: string | null }[] }) =>
    r.comptes.filter((c) => c.lu_le).map((c) => ({ date: r.date, id: c.id, lu_le: c.lu_le! })),
  );
  assert.ok(repris.length > 0, "au moins un compte repris dans l'historique");
  for (const x of repris) {
    assert.ok(x.lu_le < x.date, `${x.id}@${x.date} : lu_le doit précéder le relevé`);
    const ligne = csv.split("\n").find((l) => l.startsWith(`${x.date},${x.id},`));
    assert.ok(ligne?.endsWith(`,repris,${x.lu_le}`), `${x.id}@${x.date} : statut repris attendu`);
  }
  assert.ok(csv.split("\n").some((l) => l.endsWith(",verifie," + l.split(",")[0])), "au moins une ligne verifie");
});

t("CSV régions : territoire et note_territoire signalent le Jura bernois partiel", () => {
  const csv = R.csvRegions();
  const entete = csv.split("\n")[0];
  assert.match(entete, /,territoire,note_territoire,/);
  const lignesBe = csv.split("\n").filter((l) => l.startsWith("2027,BE,"));
  assert.ok(lignesBe.length > 0, "le Jura bernois est dans le CSV");
  for (const l of lignesBe)
    assert.match(l, /,partiel,"Jura bernois : 39 communes ; moyenne OFSP = région Berne 2 entière",/, "BE partiel + note");
  for (const l of csv.split("\n").filter((x) => x.startsWith("2027,GE,"))) assert.match(l, /,complet,,/, "GE complet");
});

console.log(`donnees : ${n} tests passés`);
