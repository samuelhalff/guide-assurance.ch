/* node --no-warnings tests/couverture.test.mts
   Libellés de couverture (src/lib/couverture.ts) : chaque nombre affiché se recompte ici, indépendamment, dans les fichiers
   de données. Une entrée partielle (Jura bernois) n'est jamais comptée comme un canton ; un canton de subsides sans barème
   lisible n'est jamais annoncé comme calculé. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as C from "../src/lib/couverture.ts";

const lire = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const resume = lire("../src/data/primes-2027-resume.json") as { cantons: { canton: string; commune: string }[] };
const subsides = lire("../src/data/subsides-2027.json") as { cantons: Record<string, { calcul: boolean }> };
let n = 0;
const ok = (f: () => void) => { f(); n++; };
const MOTS = { fr: ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix"], en: ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"] };

/* Primes repères : sept entrées, dont le Jura bernois (Saint-Imier), seule partie du canton de Berne. */
const entrees = resume.cantons.map((c) => c.canton);
const be = resume.cantons.find((c) => c.canton === "BE");
ok(() => assert.equal(be?.commune, "Saint-Imier", "l'entrée BE est le Jura bernois"));
const entiers = entrees.filter((c) => c !== "BE").length;
for (const l of ["fr", "en"] as const) {
  const lib = C.libelleReperes(l);
  ok(() => assert.ok(lib.includes(` ${MOTS[l][entiers]} `), `${l} : ${entiers} cantons entiers annoncés (« ${lib} »)`));
  ok(() => assert.ok(lib.includes(l === "fr" ? "Jura bernois" : "Bernese Jura"), `${l} : entrée partielle nommée`));
  ok(() => assert.ok(!/\b26\b|\ball\b|\btous\b/.test(lib), `${l} : pas de couverture nationale annoncée (« ${lib} »)`));
}
ok(() => assert.equal(C.libelleReperes("fr"), "Voir les primes repères des six cantons romands et du Jura bernois"));
ok(() => assert.equal(C.libelleReperes("en"), "Show the reference premiums for the six French-speaking cantons and the Bernese Jura"));
ok(() => assert.equal(C.COUVERTURE_PRIMES.cantons.length + C.COUVERTURE_PRIMES.partiels.length, entrees.length, "chaque entrée comptée une fois"));

/* Subsides : distinguer les barèmes documentés des estimations disponibles pour 2027. */
const calcules = Object.values(subsides.cantons).filter((c) => c.calcul).length;
const total = Object.keys(subsides.cantons).length;
ok(() => assert.ok(calcules < total, "au moins un canton d'information seulement (Valais en 2027)"));
ok(() => assert.equal(C.libelleSubsides("fr"),
  `Barèmes officiels de ${MOTS.fr[total]} cantons romands, estimation 2027 pour ${MOTS.fr[calcules]} d’entre eux`));
ok(() => assert.equal(C.libelleSubsides("en"),
  `Official scales for ${MOTS.en[total]} cantons, 2027 estimates for ${MOTS.en[calcules]}`));
ok(() => assert.deepEqual(C.SUBSIDES_INFORMATION, ["VS"]));
ok(() => assert.deepEqual([...C.SUBSIDES_CALCULES, ...C.SUBSIDES_INFORMATION].sort(), Object.keys(subsides.cantons).sort()));

/* Nombres en lettres jusqu'à dix, en chiffres au-delà ; zone sans partie de canton. */
ok(() => assert.equal(C.enLettres(5, "fr"), "cinq"));
ok(() => assert.equal(C.enLettres(17, "en"), "17"));
ok(() => assert.equal(C.zoneDes(C.couverture(["GE", "VD"]), "fr"), "des deux cantons romands"));
ok(() => assert.equal(C.zoneDes(C.couverture(["GE", "VD", "BE"]), "en"), "the two French-speaking cantons and the Bernese Jura"));

console.log(`couverture : ${n} vérifications OK`);
