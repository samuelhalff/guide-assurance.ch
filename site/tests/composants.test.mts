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
import { FormulaireDemande } from "../src/components/demande/formulaire-demande.tsx";
import { Choix } from "../src/components/outils/choix.tsx";
import { ChoixSegment } from "../src/components/outils/choix-segment.tsx";
import { Subsides } from "../src/components/outils/subsides.tsx";
import { SuitePrimes } from "../src/components/site/suite-primes.tsx";
import { FrontalierOption, citationsFrontalier } from "../src/components/outils/frontalier-option.tsx";
import { BandeConfiance } from "../src/components/site/bande-confiance.tsx";
import { outils } from "../src/lib/nav.ts";
import { DEMANDE, RAPPEL, TEXTE_CTA } from "../src/lib/demande.ts";
import { FormulaireRappel } from "../src/components/demande/formulaire-rappel.tsx";
import { chargerTurnstile } from "../src/components/demande/turnstile.tsx";
import { demander, ErreurAssistant, sujetCaptureAffiche } from "../src/lib/assistant.ts";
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

t("choix segmenté natif : légende, radios et état initial", () => {
  const html = rendu(h(ChoixSegment<"mois" | "an">, { label: "Période", value: "an", options: [{ value: "mois", label: "Mois" }, { value: "an", label: "Année" }], onChange: () => {} }));
  assert.match(html, /<legend[^>]*>Période<\/legend>/);
  assert.equal((html.match(/type="radio"/g) ?? []).length, 2);
  assert.equal((html.match(/checked=""/g) ?? []).length, 1);
  assert.match(html, /<input[^>]*checked=""[^>]*value="an"|<input[^>]*value="an"[^>]*checked=""/);
  assert.doesNotMatch(src("components/outils/choix-segment.tsx"), /@base-ui/);
  assert.doesNotMatch(src("components/outils/comparateur-primes.tsx"), /ToggleGroup/);
  assert.doesNotMatch(src("components/outils/subsides.tsx"), /ToggleGroup/);
});

t("liste native : le menu montre la valeur calculée, même après un choix fait avant l'hydratation", () => {
  const cantons = [{ value: "GE", label: "Genève" }, { value: "VD", label: "Vaud" }];
  const html = rendu(h(Choix<string>, { id: "c", value: "VD", options: cantons, onChange: () => {} }));
  assert.match(html, /<option value="VD" selected="">Vaud<\/option>/);
  const choix = src("components/outils/choix.tsx");
  assert.match(choix, /useLayoutEffect\(\(\) => \{[^}]*champ\.current\.selectedIndex = index;\s+\}, \[\]\)/, "réalignement au montage");
  assert.match(choix, /<select\s+ref=\{champ\}/);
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
  assert.ok(html.includes("Le filtre de modèle et votre caisse actuelle ne sont pas transmis."));
  assert.ok(avec.includes("Your model filter and current insurer are not sent."));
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

for (const locale of ["fr", "en"] as const) {
  t(`${locale} : conditions du rappel avant les choix et les coordonnées`, () => {
    const texte = TEXTE_CTA[locale].rassurance;
    assert.match(texte, locale === "fr" ? /gratuit.*sans engagement.*Suisse.*Un seul courtier partenaire/ : /Free.*Swiss residents only.*no obligation.*one partner broker/);
    for (const porte of [undefined, "sante", "frontaliers"] as const) {
      const html = rendu(h(FormulaireDemande, { locale, porte }));
      assert.ok(html.indexOf(texte) >= 0 && html.indexOf(texte) < html.indexOf("<fieldset"));
    }
    const court = rendu(h(FormulaireRappel, { locale }));
    assert.ok(court.indexOf(texte) >= 0 && court.indexOf(texte) < court.indexOf('id="nom"'));
  });

  t(`${locale} : comparaison, prime nette et barème avant tout appel commercial`, () => {
    const suite = rendu(h(SuitePrimes, { locale, emplacement: "comparateur" }));
    assert.ok(suite.includes(`href="${outils(locale).subsides}"`));
    assert.ok(suite.includes(`href="${DEMANDE[locale]}"`));
    assert.ok(suite.includes(`href="${RAPPEL[locale]}"`));
    const outil = rendu(h(Subsides, { locale }));
    assert.match(outil, /href="#ge"/);
    assert.doesNotMatch(outil, /cta-demande|barre-demande/);
    const bande = rendu(h(BandeConfiance, { locale, signaux: ["offres"] }));
    assert.doesNotMatch(bande, /class="sr"/);
    assert.match(bande, locale === "fr" ? /régions de primes.*avec accident/ : /premium regions.*with accident cover/);
  });

  t(`${locale} : les références du simulateur figurent dans les sources visibles`, () => {
    const html = rendu(h(FrontalierOption, { locale }));
    const urls = citationsFrontalier(locale);
    for (const fragment of ["#art_2", "#art_101a", "opendata.swiss", "gesamtbericht_eu-2027.pdf"])
      assert.ok(urls.some((u) => u.includes(fragment)), fragment);
    for (const url of urls) assert.ok(html.includes(`href="${url}"`), url);
  });
}

/* Unité visuelle (25.12.2026) : aucune couleur brute dans les feuilles du site, tout passe par les jetons de globals.css.
   Exceptions : dégradés de l'illustration de l'accueil (accueil.css, .paysage) et palette autonome du widget (widget.css). */
{
  const dossier = new URL("../src/app/styles/", import.meta.url);
  for (const f of ["actualites", "assistant", "confiance", "controles", "demande", "donnees", "guide", "idees", "outils-3a", "outils-libre-passage", "outils-menage-pj", "outils", "site", "tableaux"]) {
    n++;
    const css = readFileSync(new URL(`${f}.css`, dossier), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const brut = css.match(/#[0-9a-fA-F]{3,8}\b|\b(?:rgb|hsl)a?\((?!0 0 0 \/)[^)]*\)/g);
    assert.equal(brut, null, `${f}.css : couleur hors jetons ${brut}`);
  }
}

/* Turnstile : jamais de jeton simulé ; seulement le transport du script dans un DOM factice. */
{
  type Script = { onload: (() => void) | null; onerror: (() => void) | null; remove: () => void };
  const scripts: Script[] = [];
  let retraits = 0;
  const w: { turnstile?: Window["turnstile"] } = {};
  const d = {
    createElement: () => ({ onload: null, onerror: null, remove: () => { retraits++; } }),
    head: { appendChild: (s: Script) => { scripts.push(s); } },
  };
  Object.assign(globalThis, { window: w, document: d });
  try {
    const premier = chargerTurnstile();
    assert.equal(chargerTurnstile(), premier, "une seule tentative partagée");
    scripts[0].onerror!();
    await assert.rejects(premier);
    assert.equal(retraits, 1);
    const incomplet = chargerTurnstile();
    scripts[1].onload!();
    await assert.rejects(incomplet);
    assert.equal(retraits, 2);
    const deuxieme = chargerTurnstile();
    const api = { render: () => "widget", reset: () => {}, remove: () => {} };
    w.turnstile = api;
    scripts[2].onload!();
    assert.equal(await deuxieme, api);
    assert.equal(await chargerTurnstile(), api);
    n++;
  } finally {
    Reflect.deleteProperty(globalThis, "window");
    Reflect.deleteProperty(globalThis, "document");
  }
}

/* Protocole de l'assistant : échec explicite, aucun envoi sans jeton configuré, flux complet seulement.
   Le fetch factice n'appelle jamais le serveur ; les événements sont testés en mémoire. */
{
  const ancienFetch = globalThis.fetch;
  const ancienneCle = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const corps = { locale: "fr" as const, messages: [{ role: "user" as const, content: "Question" }] };
  let appels = 0;
  let flux = "";
  globalThis.fetch = async () => { appels++; return new Response(flux, { status: 200 }); };
  try {
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = "test-local";
    await assert.rejects(demander(corps, () => {}), (e) => e instanceof ErreurAssistant && e.code === "turnstile_pending");
    assert.equal(appels, 0);
    const session = { ...corps, session: "test-local" };
    const reception: string[] = [];
    flux = '{"t":"d","v":"Réponse"}\n{"t":"done","notice":"","offer":null}';
    await demander(session, (e) => reception.push(e.t));
    assert.deepEqual(reception, ["d", "done"]);
    for (flux of ["", '{"t":"d","v":"Partiel"}\n', '{"t":"d","v":"Partiel"}\n{"t":"error","error":"server"}\n', '{"t":"done","notice":"","offer":null}\n', '{"t":"d","v":12}\n']) {
      await assert.rejects(demander(session, () => {}), (e) => e instanceof ErreurAssistant && e.code === "incomplete");
    }
    assert.deepEqual(sujetCaptureAffiche("prevoyance", "fr"), { code: "prevoyance", label: "Prévoyance, 3e pilier" });
    assert.equal(sujetCaptureAffiche("prevoyance", "en").code, "prevoyance");
    assert.equal(sujetCaptureAffiche("invalide", "fr").code, "inconnu");
    n++;
  } finally {
    globalThis.fetch = ancienFetch;
    if (ancienneCle === undefined) delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
    else process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = ancienneCle;
  }
}
console.log(`composants : ${n} tests OK`);
