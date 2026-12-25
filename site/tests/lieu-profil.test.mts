/* node --no-warnings tests/lieu-profil.test.mts
   Lieu et profil du comparateur de primes : un seul résolveur (P.resoudreLieu) et un seul format de lien
   (P.ecrireHashProfil / P.lireHashProfil) pour l'accueil, les pages santé, le comparateur et les liens copiés.
   Garde-fou : un NPA à cheval sur plusieurs régions de prime ne reçoit jamais de région d'office, et la région
   choisie survit à l'aller-retour par l'adresse avec la même prime. */
import assert from "node:assert";
import fs from "node:fs";
import * as P from "../src/lib/engines/primes.ts";
import { REGIONS, hashComparateur, PROFILS } from "../src/lib/engines/regions-primes.ts";

const lire = (f: string) => JSON.parse(fs.readFileSync(new URL(`../public/data/primes-2027/${f}`, import.meta.url), "utf8"));
const NPA: P.IndexNpa = lire("npa.json");
const DONNEES = Object.fromEntries(P.CANTONS.map((c) => [c, lire(`${c}.json`) as P.DonneesCanton])) as Record<P.Canton, P.DonneesCanton>;
let n = 0;
const t = (nom: string, fn: () => void) => {
  try { fn(); n++; } catch (e) { console.error("ÉCHEC", nom); throw e; }
};

/* NPA ambigus : plus d'une région de prime dans les cantons couverts (37 dans l'index 2027). */
const AMBIGUS = Object.keys(NPA).filter((npa) => new Set(P.regionsNpa(NPA, npa).map(P.cleRegion)).size > 1);
const adulte: P.Personne[] = [{ classe: "adulte", franchise: 300, accident: false }];
const premiere = (l: P.Lieu) => P.offresFoyer(DONNEES[l.canton], l.region, adulte).min;

t("les NPA ambigus sont repérés (1053 et 1290 compris)", () => {
  assert.ok(AMBIGUS.length >= 30, `seulement ${AMBIGUS.length}`);
  assert.ok(AMBIGUS.includes("1053") && AMBIGUS.includes("1290"));
});

t("NPA ambigu seul : il faut choisir, aucune région d'office", () => {
  for (const npa of AMBIGUS) {
    const r = P.resoudreLieu(NPA, npa);
    assert.strictEqual(r.etat, "choisir", npa);
    if (r.etat === "choisir") assert.strictEqual(new Set(r.choix.map(P.cleRegion)).size, r.choix.length);
    /* Une clé inconnue (lien modifié à la main) ne tranche pas non plus. */
    assert.strictEqual(P.resoudreLieu(NPA, npa, "GE.9").etat, "choisir", `${npa} clé inconnue`);
  }
});

t("aller-retour de chaque région des NPA ambigus : libellé, lien, même prime", () => {
  for (const npa of AMBIGUS) {
    for (const l of P.regionsNpa(NPA, npa).map((x) => ({ ...x, npa }))) {
      /* 1. Le libellé de la suggestion désigne la région. */
      const parLibelle = P.resoudreLieu(NPA, P.libelleLieu(npa, l.communes, l.canton));
      assert.ok(parLibelle.etat === "trouve" && P.cleRegion(parLibelle.lieu) === P.cleRegion(l), `${npa} libellé ${l.communes}`);
      /* 2. Formulaire d'entrée → adresse du comparateur → relecture. */
      const h = P.lireHashProfil(`#${P.hashEntree(NPA, P.libelleLieu(npa, l.communes, l.canton), 1990)}`);
      assert.strictEqual(h.npa, npa);
      assert.strictEqual(h.cle, P.cleRegion(l), `${npa} entrée`);
      /* 3. Lien copié depuis le comparateur → réouverture. */
      const copie = P.lireHashProfil(`#${P.ecrireHashProfil({ lieu: l, personnes: [{ naissance: "1990", franchise: 300, accident: false }] })}`);
      const rouvert = P.resoudreLieu(NPA, copie.npa!, copie.cle);
      assert.ok(rouvert.etat === "trouve", `${npa} réouverture`);
      if (rouvert.etat === "trouve") {
        assert.strictEqual(P.cleRegion(rouvert.lieu), P.cleRegion(l));
        assert.strictEqual(premiere(rouvert.lieu), premiere(l), `${npa} prime`);
      }
      assert.deepStrictEqual(copie.personnes, [{ naissance: "1990", franchise: 300, accident: false }]);
    }
  }
});

t("1053 : Cugy et Lausanne n'ont pas la même prime, le choix compte", () => {
  const [a, b] = P.regionsNpa(NPA, "1053").map((x) => ({ ...x, npa: "1053" }));
  assert.notStrictEqual(premiere(a), premiere(b));
  const cugy = P.resoudreLieu(NPA, "1053 Cugy");
  assert.ok(cugy.etat === "trouve" && cugy.lieu.region === 2 && cugy.lieu.canton === "VD");
});

t("NPA ambigu tapé dans un formulaire d'entrée : NPA seul, sans région", () => {
  const h = P.lireHashProfil(`#${P.hashEntree(NPA, "1290", 1985)}`);
  assert.strictEqual(h.npa, "1290");
  assert.strictEqual(h.cle, undefined);
  assert.strictEqual(h.personnes[0].naissance, "1985");
});

t("nom de commune exact avant une sous-chaîne : Vevey, Bulle, Lausanne", () => {
  const vevey = P.resoudreLieu(NPA, "Vevey");
  assert.ok(vevey.etat === "trouve" && vevey.lieu.npa === "1800" && vevey.lieu.canton === "VD", JSON.stringify(vevey));
  const bulle = P.resoudreLieu(NPA, "bulle");
  assert.ok(bulle.etat === "trouve" && bulle.lieu.canton === "FR" && bulle.lieu.region === 2, JSON.stringify(bulle));
  assert.strictEqual(P.suggestions(NPA, "Vevey", 1)[0].npa, "1800");
  assert.strictEqual(P.suggestions(NPA, "Bulle", 1)[0].communes.split(" · ")[0], "Bulle");
  const lausanne = P.resoudreLieu(NPA, "Lausanne");
  assert.ok(lausanne.etat === "trouve" && lausanne.lieu.canton === "VD" && lausanne.lieu.region === 1);
  /* Vevey par le formulaire d'entrée : région certaine, la saisie reste un nom (aucun NPA écrit pour le visiteur). */
  const h = P.lireHashProfil(`#${P.hashEntree(NPA, "Vevey", null)}`);
  assert.deepStrictEqual([h.npa, h.cle, h.q], [undefined, "VD.1", "Vevey"]);
  const rouvert = P.resoudreLieu(NPA, h.q!, h.cle);
  assert.ok(rouvert.etat === "trouve" && P.cleRegion(rouvert.lieu) === "VD.1");
});

t("nom de commune : la région seule, jamais un NPA que le visiteur n'a pas donné", () => {
  for (const nom of ["Genève", "Lausanne", "Vevey", "bulle"]) {
    const r = P.resoudreLieu(NPA, nom);
    assert.ok(r.etat === "trouve", nom);
    assert.strictEqual(r.lieu.npaDeduit, true, nom);
    assert.strictEqual(P.npaDuVisiteur(r.lieu), undefined, nom);
    const lien = P.ecrireHashProfil({ lieu: r.lieu, q: nom, personnes: [] });
    assert.doesNotMatch(lien, /npa=/, `${nom} : ${lien}`);
  }
  /* Genève et Lausanne ont plusieurs NPA dans la même région : le premier de l'index n'est pas celui du visiteur. */
  for (const nom of ["Genève", "Lausanne"]) {
    const r = P.resoudreLieu(NPA, nom);
    assert.ok(r.etat === "trouve");
    const sa = (x: string) => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    const npas = Object.entries(NPA).filter(([, l]) => l.some((x) => x[0] === r.lieu.canton && x[1] === r.lieu.region && sa(x[2]).split(" · ").includes(sa(nom)))).length;
    assert.ok(npas > 1, nom);
  }
  /* NPA tapé (seul, avec la commune, ou libellé d'une suggestion) : c'est celui du visiteur. */
  for (const saisie of ["1201", "1053 Cugy", "1800 Vevey (VD)"]) {
    const r = P.resoudreLieu(NPA, saisie);
    assert.ok(r.etat === "trouve", saisie);
    assert.strictEqual(P.npaDuVisiteur(r.lieu), saisie.slice(0, 4), saisie);
  }
  /* Le comparateur ne passe au bloc d'offres et aux formulaires que le NPA du visiteur. */
  const src = fs.readFileSync(new URL("../src/components/outils/comparateur-primes.tsx", import.meta.url), "utf8");
  assert.match(src, /profil=\{\{ npa: P\.npaDuVisiteur\(lieu\) \?\? "",/);
  assert.doesNotMatch(src, /npa: lieu\.npa/);
});

t("saisie partielle ou inconnue : rien n'est deviné", () => {
  assert.strictEqual(P.resoudreLieu(NPA, "Lau").etat, "incomplet");
  assert.strictEqual(P.resoudreLieu(NPA, "0000").etat, "inconnu");
  assert.strictEqual(P.resoudreLieu(NPA, "8001").etat, "inconnu"); // Zurich, hors des cantons couverts
  assert.strictEqual(P.resoudreLieu(NPA, "").etat, "vide");
  const h = P.lireHashProfil(`#${P.hashEntree(NPA, "Lau", null)}`);
  assert.deepStrictEqual([h.npa, h.cle, h.q], [undefined, undefined, "Lau"]);
});

t("lecture du lien : valeurs invalides ignorées", () => {
  const h = P.lireHashProfil("#npa=12a4&lieu=ZH.1&p=19x0.300,1990.300.1,2015");
  assert.strictEqual(h.npa, undefined);
  assert.strictEqual(h.cle, undefined);
  assert.deepStrictEqual(h.personnes, [{ naissance: "1990", franchise: 300, accident: true }, { naissance: "2015", franchise: null, accident: null }]);
  assert.strictEqual(P.lireHashProfil("#npa=1053&lieu=VD.2").cle, "VD.2");
  assert.strictEqual(P.lireHashProfil(`#q=${encodeURIComponent("<b>")}`).q, undefined);
  assert.strictEqual(P.lireHashProfil(`#p=${Array(9).fill("1990").join(",")}`).personnes.length, P.MAX_PERSONNES);
});

t("liens des pages par région : chaque lien rouvre sa région", () => {
  for (const r of REGIONS) {
    const h = P.lireHashProfil(hashComparateur(r, PROFILS[0]));
    assert.strictEqual(h.npa, undefined, `${r.cle} : le lien ne donne pas de NPA pour le visiteur`);
    const res = P.resoudreLieu(NPA, h.q!, h.cle);
    assert.ok(res.etat === "trouve" && res.lieu.canton === r.canton && res.lieu.region === r.region, `${r.cle} ${h.q}`);
    assert.strictEqual(P.npaDuVisiteur(res.lieu), undefined, `${r.cle} : NPA déduit`);
  }
});

console.log(`lieu-profil : ${n} tests OK (${AMBIGUS.length} NPA ambigus)`);
