/* node --no-warnings --import ./tests/support/resolution.mjs tests/demande-envoi.test.mts
   Envoi des demandes côté navigateur (src/lib/demande-envoi.ts, demande-comparateur.ts, champs-transmis.ts) : mêmes règles
   que le contrat (shared/demande/schema.ts, inchangé), délai minimal respecté, profil du comparateur transmissible et
   phrase de confidentialité dérivée des clés réellement envoyées. */
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
import { demandeSchema, isLikelyBot, MIN_ELAPSED_MS, type Demande } from "@shared/demande/schema";
import { CURRENT_CONSENT_VERSION } from "@shared/demande/consent-public";
import * as E from "../src/lib/demande-envoi.ts";
import { demandeComparateur } from "../src/lib/demande-comparateur.ts";
import { CHAMPS_PROFIL_COMPARATEUR, CHAMPS_PROFIL_FRONTALIER, CHAMPS_PROFIL_OUTILS, COURTS_CHAMPS, PHRASE_PRIVEE_COMPARATEUR, PHRASE_PRIVEE_FRONTALIER, PHRASE_PRIVEE_OUTILS, listeChampsFrontalier, listeChampsProfil } from "../src/lib/champs-transmis.ts";

let n = 0;
const t = (nom: string, fn: () => void) => {
  try { fn(); n++; } catch (e) { console.error("ÉCHEC", nom); throw e; }
};
const AN = new Date().getUTCFullYear();
const contact = { fullName: "Marie Dupont", phone: "+41791234567" };
const complete = (d: Partial<Demande>): Demande => ({
  locale: "fr", source: "form", contact, consent: true, consentVersion: CURRENT_CONSENT_VERSION.contact, website: "", elapsedMs: 5000,
  ...(d as Demande),
});

t("e-mail : règle du contrat (a..b@example.ch refusé)", () => {
  assert.ok(!E.emailValide("a..b@example.ch"));
  assert.ok(!E.emailValide("marie@"));
  assert.ok(E.emailValide("marie.dupont@example.ch"));
  assert.ok(E.emailValide("  marie.dupont@example.ch "));
});
t("année de naissance : jusqu'à l'année en cours, pas l'an prochain", () => {
  assert.ok(E.anneeNaissanceValide(AN));
  assert.ok(!E.anneeNaissanceValide(AN + 1));
  assert.ok(!E.anneeNaissanceValide(1899));
  assert.ok(E.anneeNaissanceValide(1990));
});
t("NPA : quatre chiffres, pas de 0000", () => {
  assert.ok(E.npaValide("1201"));
  assert.ok(!E.npaValide("0000"));
  assert.ok(!E.npaValide("120"));
  assert.ok(!E.npaValide("12a1"));
});
t("délai minimal : un envoi rapide attend au lieu d'être ignoré", () => {
  assert.strictEqual(E.attenteAvantEnvoi(1000, 2000), MIN_ELAPSED_MS + E.MARGE_ENVOI_MS - 1000);
  assert.strictEqual(E.attenteAvantEnvoi(1000, 1000 + MIN_ELAPSED_MS + E.MARGE_ENVOI_MS), 0);
  /* Après l'attente, la durée envoyée passe le contrôle anti-robot du serveur. */
  const ouvert = 10_000, envoi = ouvert + 400;
  const apres = envoi + E.attenteAvantEnvoi(ouvert, envoi);
  assert.ok(!isLikelyBot({ website: "", elapsedMs: E.dureeOuverture(ouvert, apres) }));
  assert.ok(isLikelyBot({ website: "", elapsedMs: E.dureeOuverture(ouvert, envoi) }), "sans attente, la demande serait ignorée");
});
t("validateur du contrat : chemins des champs refusés", () => {
  const ok = complete({ porte: "rappel", besoin: ["sante"] });
  assert.deepStrictEqual(E.erreursContrat(ok), []);
  const mail = complete({ porte: "sante", besoin: ["lamal"], residence: { livesInSwitzerland: true, npa: "1201", birthYear: 1990, householdSize: 1 }, details: { comparateur: ["1990.300.0"] }, contact: { ...contact, email: "a..b@example.ch" } });
  assert.ok(E.erreursContrat(mail).includes("contact.email"));
  const futur = complete({ porte: "sante", besoin: ["lamal"], residence: { livesInSwitzerland: true, npa: "1201", birthYear: AN + 1, householdSize: 1 }, details: { comparateur: ["1990.300.0"] } });
  assert.ok(E.erreursContrat(futur).includes("residence.birthYear"));
});

const maintenant = new Date(Date.UTC(AN, 11, 24));
t("comparateur : enfant né l'an prochain simulé mais pas transmis, demande valide", () => {
  const { demande, exclus } = demandeComparateur({ npa: "1201", personnes: [
    { annee: 1985, franchise: 300, accident: false }, { annee: 1987, franchise: 2500, accident: true }, { annee: AN + 1, franchise: 0, accident: true },
  ] }, { habiteSuisse: true, maintenant });
  assert.strictEqual(exclus.length, 1);
  assert.ok(demande);
  assert.deepStrictEqual(demande!.details, { comparateur: ["1985.300.0", "1987.2500.1"] });
  assert.strictEqual(demande!.residence!.householdSize, 2);
  assert.deepStrictEqual(E.erreursContrat(complete(demande!)), []);
  assert.ok(demandeSchema.safeParse(complete(demande!)).success);
});
t("comparateur : foyer de trois personnes et six personnes acceptés tels quels", () => {
  for (const k of [3, 6]) {
    const personnes = Array.from({ length: k }, (_, i) => ({ annee: 1980 + i, franchise: 300, accident: i % 2 === 0 }));
    const { demande, exclus } = demandeComparateur({ npa: "1053", personnes }, { habiteSuisse: true, maintenant });
    assert.strictEqual(exclus.length, 0);
    assert.strictEqual(demande!.residence!.householdSize, Math.min(4, k));
    assert.deepStrictEqual(E.erreursContrat(complete(demande!)), [], `foyer de ${k}`);
  }
});
t("comparateur : seulement des personnes à naître → aucune demande", () => {
  assert.strictEqual(demandeComparateur({ npa: "1201", personnes: [{ annee: AN + 1, franchise: 0, accident: true }] }, { habiteSuisse: true, maintenant }).demande, null);
});
t("comparateur : sans « J’habite en Suisse » coché, aucune résidence n'est déclarée et le contrat refuse l'envoi", () => {
  const profil = { npa: "1201", personnes: [{ annee: 1990, franchise: 300, accident: false }] };
  const { demande } = demandeComparateur(profil, { maintenant });
  assert.strictEqual(demande!.residence, undefined);
  assert.ok(E.erreursContrat(complete(demande!)).includes("residence"));
  assert.strictEqual(demandeComparateur(profil, { habiteSuisse: true, maintenant }).demande!.residence!.livesInSwitzerland, true);
  const bloc = readFileSync(new URL("../src/components/outils/offre-comparateur.tsx", import.meta.url), "utf8");
  assert.match(bloc, /confirmerResidence\n/, "le bloc d'offres doit demander la case « J’habite en Suisse »");
  assert.match(bloc, /demandeComparateur\(\{ \.\.\.profil, npa \}, \{ habiteSuisse \}\)/);
  assert.match(bloc, /npa=\{\{ initial: profil\.npa, valider:/, "le NPA du domicile est demandé dans le bloc");
  /* Sans NPA tapé (lieu donné par un nom de commune), la demande ne part pas. */
  const sansNpa = demandeComparateur({ ...profil, npa: "" }, { habiteSuisse: true, maintenant }).demande!;
  assert.ok(E.erreursContrat(complete(sansNpa)).some((c) => c.startsWith("residence")));
});
t("comparateur : le bouton « Recevoir des offres » de la barre du bas suit la présence du formulaire", () => {
  const bloc = readFileSync(new URL("../src/components/outils/offre-comparateur.tsx", import.meta.url), "utf8");
  const page = readFileSync(new URL("../src/components/outils/comparateur-primes.tsx", import.meta.url), "utf8");
  assert.match(bloc, /const formulaire = demande !== null;[\s\S]*onDisponible\?\.\(formulaire\)/);
  assert.match(bloc, /return \(\) => onDisponible\?\.\(false\)/);
  assert.match(page, /onDisponible=\{setOffreDispo\}/);
  const bouton = /\{([^{}]*)\? null : \(\s*<Button[\s\S]{0,300}?offreRef\.current\?\.ouvrir\(\)/.exec(page);
  assert.ok(bouton && bouton[1].includes("!offreDispo"), "bouton de la barre affiché sans formulaire");
});
t("phrase de confidentialité : les clés annoncées sont celles envoyées", () => {
  const { demande } = demandeComparateur({ npa: "1201", personnes: [{ annee: 1990, franchise: 300, accident: false }] }, { habiteSuisse: true, maintenant });
  const envoyees = [...Object.keys(demande!.residence!), ...Object.keys(demande!.details!)].sort();
  assert.deepStrictEqual(envoyees, [...CHAMPS_PROFIL_COMPARATEUR].sort());
  for (const loc of ["fr", "en"] as const) assert.ok(PHRASE_PRIVEE_COMPARATEUR[loc].includes(listeChampsProfil(loc)), loc);
  assert.match(PHRASE_PRIVEE_COMPARATEUR.fr, /que si vous demandez à être rappelé/);
  assert.match(PHRASE_PRIVEE_COMPARATEUR.en, /only receive them if you ask for a call back/);
});
/* Simulateur frontalier : les clés du préremplissage (hors porte) sont celles que la phrase de confidentialité annonce,
   et aucune phrase ne promet que rien n'est transmis sans dire ce que transmet une demande de rappel. */
t("phrase de confidentialité du simulateur : les clés annoncées sont celles du préremplissage", () => {
  const src = readFileSync(new URL("../src/components/outils/simulateur-frontalier.tsx", import.meta.url), "utf8");
  const corps = /function prerempli\(\)\s*\{[\s\S]*?ecrirePreremplissage\(\{([\s\S]*?)\}\);/.exec(src);
  assert.ok(corps, "fonction prerempli introuvable");
  const cles = [...corps[1].matchAll(/(?:^|[,{(\s])(\w+)\s*:/g)].map((m) => m[1]).filter((k) => k !== "porte").sort();
  assert.deepStrictEqual([...new Set(cles)], [...CHAMPS_PROFIL_FRONTALIER].sort());
  for (const loc of ["fr", "en"] as const) {
    assert.ok(PHRASE_PRIVEE_FRONTALIER[loc].includes(listeChampsFrontalier(loc)), loc);
    assert.match(PHRASE_PRIVEE_OUTILS[loc], loc === "fr" ? /demande de rappel/ : /call-back request/);
    assert.match(PHRASE_PRIVEE_OUTILS[loc], loc === "fr" ? /jamais vos revenus/ : /never your income/);
  }
});
/* Phrase commune : elle cite chaque champ que transmet l'un ou l'autre parcours de rappel (union des deux listes), y compris
   la confirmation de résidence du comparateur et la situation de frontalier du simulateur. */
t("phrase commune de confidentialité : union des champs des deux parcours", () => {
  assert.deepStrictEqual([...CHAMPS_PROFIL_OUTILS].sort(), [...new Set([...CHAMPS_PROFIL_COMPARATEUR, ...CHAMPS_PROFIL_FRONTALIER])].sort());
  for (const loc of ["fr", "en"] as const) for (const c of CHAMPS_PROFIL_OUTILS) assert.ok(PHRASE_PRIVEE_OUTILS[loc].includes(COURTS_CHAMPS[loc][c]), `${loc} : ${c} absent de la phrase commune`);
  assert.match(PHRASE_PRIVEE_OUTILS.fr, /J’habite en Suisse/);
  assert.match(PHRASE_PRIVEE_OUTILS.fr, /situation de frontalier/);
  assert.match(PHRASE_PRIVEE_OUTILS.en, /I live in Switzerland/);
  assert.match(PHRASE_PRIVEE_OUTILS.en, /cross-border situation/);
});
/* Le guide des frontaliers ne présente que le simulateur : il cite la phrase propre au simulateur, pas la phrase commune
   (qui annonce franchise et couverture accident, que le simulateur ne transmet pas). */
t("guide des frontaliers : phrase de confidentialité du simulateur", () => {
  for (const f of ["fr", "en"]) {
    const md = readFileSync(new URL(`../content/${f}/frontaliers.md`, import.meta.url), "utf8");
    assert.ok(md.includes("{{PRIVE_FRONTALIER}}") && !md.includes("{{PRIVE_OUTILS}}"), f);
  }
});
/* Couche d'envoi : la résidence n'est transmise qu'avec la confirmation du visiteur dans ce parcours. */
{
  const appels: string[] = [];
  const faux = (async (url: string, init: RequestInit) => { appels.push(`${url} ${init.body}`); return new Response(null, { status: 202 }); }) as typeof fetch;
  const base = { porte: "rappel", besoin: ["lamal"] } as unknown as Demande;
  const avecRes = { ...base, residence: { livesInSwitzerland: true, npa: "1201" } } as unknown as Demande;
  const frontalier = { porte: "rappel", besoin: ["frontaliers"] } as unknown as Demande;
  assert.deepStrictEqual(await E.envoyerDemande(avecRes, { habiteSuisse: false }, faux), { refus: "residence" });
  assert.deepStrictEqual(await E.envoyerDemande(frontalier, { habiteSuisse: false }, faux), { refus: "residence" });
  assert.deepStrictEqual(await E.envoyerDemande({ ...frontalier, porte: "frontaliers" } as unknown as Demande, { habiteSuisse: false }, faux), { refus: "residence" });
  assert.strictEqual(appels.length, 0, "aucun envoi sans confirmation");
  assert.strictEqual(((await E.envoyerDemande(avecRes, { habiteSuisse: true }, faux)) as Response).status, 202);
  assert.strictEqual(((await E.envoyerDemande(base, { habiteSuisse: false }, faux)) as Response).status, 202);
  assert.strictEqual(appels.length, 2);
  assert.ok(appels.every((a) => a.startsWith("/api/demande ")));
  n++;
}
t("tous les parcours passent par envoyerDemande avec la réponse du visiteur", () => {
  const { readdirSync, statSync } = require("node:fs") as typeof import("node:fs");
  const racine = new URL("../src/", import.meta.url).pathname;
  const fichiers: string[] = [];
  const marcher = (d: string) => { for (const f of readdirSync(d)) { const c = d + "/" + f; if (statSync(c).isDirectory()) marcher(c); else if (/\.tsx?$/.test(f)) fichiers.push(c); } };
  marcher(racine.replace(/\/$/, ""));
  const envois = fichiers.filter((f) => /["'`]\/api\/demande["'`]/.test(readFileSync(f, "utf8")));
  assert.deepStrictEqual(envois.map((f) => f.slice(racine.length)), ["lib/demande-envoi.ts"], "un seul fichier appelle /api/demande");
  const appelants = { "components/demande/formulaire-rappel.tsx": /envoyerDemande\(corps, \{ habiteSuisse \}\)/, "components/demande/capture-rappel.tsx": /envoyerDemande\(corps, \{ habiteSuisse \}\)/, "components/demande/formulaire-demande.tsx": /envoyerDemande\(corps, \{ habiteSuisse: enSuisse === true \}\)/ };
  for (const [f, re] of Object.entries(appelants)) assert.match(readFileSync(racine + f, "utf8"), re, f);
  for (const f of fichiers) assert.doesNotMatch(readFileSync(f, "utf8"), /habiteSuisse: true\b/, `confirmation écrite en dur : ${f}`);
  assert.match(readFileSync(racine + "components/demande/formulaire-demande.tsx", "utf8"), /useState<boolean \| null>\(null\)/, "formulaire complet : aucune réponse par défaut");
});
console.log(`demande-envoi : ${n} tests OK`);
