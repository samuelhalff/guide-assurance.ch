/* node --no-warnings tests/eligibilite-rappel.test.mts
   Règle unique « qui peut être rappelé » (src/lib/eligibilite-rappel.ts) : la phrase affichée reste vraie tant que le
   contrat de demande (shared/demande, inchangé) refuse une résidence hors de Suisse, et les ressources proposées existent.
   Le parcours affiché (condition avant tout lien vers le formulaire) est contrôlé dans tests/html.test.mts, règle 6. */
import assert from "node:assert";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import * as E from "../src/lib/eligibilite-rappel.ts";
import { RESIDENCE, PORTES } from "../../shared/demande/portes.ts";

let n = 0;
const t = (nom: string, fn: () => void) => {
  try { fn(); n++; } catch (e) { console.error("ÉCHEC", nom); throw e; }
};
const schema = readFileSync(new URL("../../shared/demande/schema.ts", import.meta.url), "utf8");

t("le contrat refuse toujours une résidence hors de Suisse (la condition affichée est vraie)", () => {
  assert.match(schema, /livesInSwitzerland: z\.literal\(true\)/);
  assert.ok(RESIDENCE.francaisInfo.fr.includes("France") && RESIDENCE.francaisInfo.en.includes("France"));
});
t("la règle vise les frontaliers seulement, et des portes qui existent", () => {
  assert.ok(E.rappelSousCondition("frontaliers"));
  for (const p of PORTES) if (p !== "frontaliers") assert.ok(!E.rappelSousCondition(p), p);
  assert.ok(!E.rappelSousCondition(undefined));
  for (const p of E.PUBLIC_HORS_SUISSE) assert.ok((PORTES as readonly string[]).includes(p), p);
});
/* Adresses publiées : slugs des contenus (front matter) et routes de src/app. */
const publiees = new Set<string>();
for (const loc of ["fr", "en"]) {
  const dir = new URL(`../content/${loc}/`, import.meta.url);
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".md"))) {
    const m = readFileSync(new URL(f, dir), "utf8").match(/^slug:\s*(\S+)/m);
    if (m) publiees.add(m[1]);
  }
}
t("ressources proposées : mêmes pages en FR et EN, toutes publiées", () => {
  assert.strictEqual(E.RESSOURCES_HORS_SUISSE.fr.length, E.RESSOURCES_HORS_SUISSE.en.length);
  for (const loc of ["fr", "en"] as const)
    for (const r of E.RESSOURCES_HORS_SUISSE[loc]) {
      const route = new URL(`../src/app/(${loc})${r.href}page.tsx`, import.meta.url);
      assert.ok(publiees.has(r.href) || existsSync(route), `${loc} ${r.href}`);
    }
});
t("demande courte : sans « J’habite en Suisse » coché, un sujet frontaliers ne part pas", () => {
  assert.deepStrictEqual(E.residenceDemande({ exiger: true, habiteSuisse: false, npa: "" }), { refus: "residence" });
  assert.deepStrictEqual(E.residenceDemande({ exiger: true, habiteSuisse: false, npa: "1201" }), { refus: "residence" });
  assert.deepStrictEqual(E.residenceDemande({ exiger: true, habiteSuisse: true, npa: "" }), {});
  assert.deepStrictEqual(E.residenceDemande({ exiger: true, habiteSuisse: true, npa: "1201" }), { residence: { livesInSwitzerland: true, npa: "1201" } });
  /* Autre sujet : le NPA tapé (domicile) part seul, rien n'est supposé sans NPA. */
  assert.deepStrictEqual(E.residenceDemande({ exiger: false, habiteSuisse: false, npa: "" }), {});
  for (const loc of ["fr", "en"] as const) assert.strictEqual(E.TEXTE_RESIDENCE[loc].confirmer.replace("’", "'"), RESIDENCE.question[loc]);
});
t("formulaire court : la résidence vient de residenceDemande, exigée pour un sujet sous condition", () => {
  const src = readFileSync(new URL("../src/components/demande/formulaire-rappel.tsx", import.meta.url), "utf8");
  assert.match(src, /residenceDemande\(\{ exiger: sousCondition, habiteSuisse, npa \}\)/);
  assert.match(src, /const sousCondition = rappelSousCondition\(sujet\)/);
  assert.doesNotMatch(src, /livesInSwitzerland/, "la résidence ne doit pas être écrite à la main dans le formulaire");
});
console.log(`eligibilite-rappel : ${n} tests OK`);
