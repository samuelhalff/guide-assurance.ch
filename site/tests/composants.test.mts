/* node --no-warnings --import ./tests/support/resolution.mjs tests/composants.test.mts
   Composants rendus pour de vrai (react-dom/server, .tsx transpilé par tests/support/resolution-hooks.mjs) : ce que le
   visiteur reçoit, pas le HTML exporté. Champ du revenu du simulateur (saisie gardée telle quelle, format refusé
   signalé), résumé de la barre du bas (nom accessible = texte visible), case « J’habite en Suisse » des demandes
   courtes, NPA du bloc d'offres (format et région), libellé de la condition du 1er juillet dans la lettre. */
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { createElement as h, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ChampRevenu, ResumeBarre } from "../src/components/outils/simulateur-frontalier.tsx";
import { FormulaireRappel } from "../src/components/demande/formulaire-rappel.tsx";
import { CaptureRappel } from "../src/components/demande/capture-rappel.tsx";
import { OffreComparateur, validationNpa } from "../src/components/outils/offre-comparateur.tsx";
import { LettreResiliation } from "../src/components/outils/lettre-resiliation.tsx";
import { CONDITION_JUILLET } from "../src/lib/engines/delais.ts";
import { TEXTE_RESIDENCE } from "../src/lib/eligibilite-rappel.ts";

let n = 0;
const t = (nom: string, fn: () => void) => {
  try { fn(); n++; } catch (e) { console.error("ÉCHEC", nom); throw e; }
};
const rendu = (el: ReactElement) => renderToStaticMarkup(el);
const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");

t("simulateur : le champ revenu transmet la saisie telle quelle et signale un format refusé", () => {
  for (const saisie of ["30000,50", "30000-50", "30 000 + 500", "60'000.25", "12345678901234567890 + 500"]) {
    let recu: string | null = null;
    const el = ChampRevenu({ id: "r", aide: "a", valeur: "", onValeur: (v) => (recu = v) }) as ReactElement<{ onChange: (e: { target: { value: string } }) => void }>;
    el.props.onChange({ target: { value: saisie } });
    assert.strictEqual(recu, saisie, `gestionnaire de saisie : ${saisie}`);
  }
  for (const [valeur, invalide] of [["30000,50", false], ["30'000.50", false], ["30000-50", true], ["30 000 + 500", true], ["CHF 55000", true], ["12345678901234567890 + 500", true]] as const) {
    const html = rendu(h(ChampRevenu, { id: "r", aide: "a", valeur, onValeur: () => {} }));
    assert.strictEqual(/aria-invalid="true"/.test(html), invalide, valeur);
  }
  const simu = src("components/outils/simulateur-frontalier.tsx");
  /* Aucun champ du simulateur ne tronque ni ne filtre la saisie avant de la juger. */
  assert.doesNotMatch(simu, /maxLength=/, "pas de troncature par le navigateur");
  for (const h of simu.match(/onChange=\{\(e\) => [^\n]*\}/g) ?? []) assert.doesNotMatch(h, /\.slice\(|\.replace\(/, h);
  assert.match(simu, /<ChampRevenu id=\{`sf-r-\$\{p\.id\}`\}/, "le simulateur utilise ChampRevenu");
});

t("simulateur : résumé de la barre, nom accessible = texte visible", () => {
  const html = rendu(h(ResumeBarre, { texte: "France ≈ CHF 1 322 · LAMal dès CHF 3 000", onClick: () => {} }));
  assert.doesNotMatch(html, /aria-label/);
  assert.match(html, />France ≈ CHF 1 322 · LAMal dès CHF 3 000<\/button>/);
  const simu = src("components/outils/simulateur-frontalier.tsx");
  assert.match(simu, /<BarreFlottante[^>]*barre-frontalier[^>]*>\s*<ResumeBarre /, "la barre du simulateur affiche ResumeBarre");
});

const caseResidence = (html: string, loc: "fr" | "en") => html.includes(TEXTE_RESIDENCE[loc].confirmer) && /role="checkbox"/.test(html);

t("formulaire court : case « J’habite en Suisse » présente (FR, EN)", () => {
  for (const loc of ["fr", "en"] as const) assert.ok(caseResidence(rendu(h(FormulaireRappel, { locale: loc })), loc), loc);
});

t("demande courte : la case suit confirmerResidence (assistant, bloc d'offres)", () => {
  const props = { locale: "fr" as const, idBase: "x", titre: "T", intro: null, bouton: "B", demande: () => ({ porte: "rappel" as const, besoin: ["frontaliers"] }), evenements: { vue: "assistant_offre_vue" as const, envoyee: "assistant_offre_envoyee" as const } };
  assert.ok(caseResidence(rendu(h(CaptureRappel, { ...props, confirmerResidence: true })), "fr"));
  assert.ok(!rendu(h(CaptureRappel, props)).includes(TEXTE_RESIDENCE.fr.confirmer));
  /* L'assistant applique la règle partagée au sujet qu'il a déduit. */
  assert.match(src("components/assistant/assistant.tsx"), /confirmerResidence=\{rappelSousCondition\(m\.captureSujet\)\}/);
});

t("bloc d'offres : case obligatoire et NPA demandé, prérempli seulement par le NPA du visiteur", () => {
  const AN = new Date().getFullYear();
  const html = rendu(h(OffreComparateur, { locale: "fr", profil: { npa: "", personnes: [{ annee: 1990, franchise: 300, accident: false }] }, ecartAn: null, npaDansRegion: () => true }));
  assert.ok(caseResidence(html, "fr"));
  assert.match(html, /id="offre-comparateur-npa"[^>]*value=""/);
  const avec = rendu(h(OffreComparateur, { locale: "en", profil: { npa: "1202", personnes: [{ annee: 1990, franchise: 300, accident: false }] }, ecartAn: null, npaDansRegion: () => true }));
  assert.match(avec, /id="offre-comparateur-npa"[^>]*value="1202"/);
  /* Profil sans personne transmissible : ni formulaire ni case. */
  const aucun = rendu(h(OffreComparateur, { locale: "fr", profil: { npa: "1201", personnes: [{ annee: AN + 1, franchise: 0, accident: true }] }, ecartAn: null, npaDansRegion: () => true }));
  assert.ok(!aucun.includes("offre-comparateur-npa"));
});

t("bloc d'offres : NPA à quatre chiffres et dans la région du calcul", () => {
  const regionGE = (v: string) => v.startsWith("12");
  const v = validationNpa("fr", regionGE);
  assert.strictEqual(v("1202"), null);
  assert.ok(v("120"));
  assert.ok(v("0000"));
  assert.ok(v("1003")?.includes("région"), "NPA hors de la région refusé");
  assert.match(src("components/outils/offre-comparateur.tsx"), /npa=\{\{ initial: profil\.npa, valider: validationNpa\(locale, npaDansRegion\) \}\}/);
  assert.match(src("components/outils/comparateur-primes.tsx"), /npaDansRegion=\{\(v\) => [^\n]*P\.regionsNpa\(index!, v\)\.some\(\(x\) => P\.cleRegion\(x\) === P\.cleRegion\(lieu\)\)/);
});

t("lettre de résiliation : option de la condition du 1er juillet (FR, EN)", () => {
  for (const loc of ["fr", "en"] as const) {
    const html = rendu(h(LettreResiliation, { aujourdhuiIso: "2026-12-01", locale: loc }));
    assert.ok(html.includes(CONDITION_JUILLET[loc].libelle.replace(/'/g, "&#x27;")), loc);
    assert.doesNotMatch(html, /Franchise de 300 francs et libre choix|Deductible of CHF 300 and free choice/);
  }
});

console.log(`composants : ${n} tests OK`);
