/* Même moteur et mêmes entrées que les outils. Aucun scénario ne lit une saisie utilisateur. */
import historique from "../data/taux-3a-historique.json" with { type: "json" };
import { abs } from "./site.ts";
import { comparerFoyer, PROVISOIRE_VERIFIE_LE, type PersonneFoyer } from "./engines/frontaliers.ts";
import { offres, stats } from "./engines/primes-ue.ts";
import france from "../data/primes-eu-fr-2027.json" with { type: "json" };
import europe from "../data/primes-eu-2027.json" with { type: "json" };
import barometre from "../data/barometre.json" with { type: "json" };

export const annee = france.annee;
export const change = 0.93; // Hypothèse commune à tous les cas, en CHF pour 1 EUR
export const chemins = { fr: "/donnees/", en: "/en/data/" };
export const ids = ["frontaliers", "primes-ue", "cantons"] as const;
export type Jeu = typeof ids[number];
export const formats = ["csv", "json"] as const;
export const fichier = (id: Jeu, format: typeof formats[number]) => `${id}-${annee}.${format}`;
export const lien = (id: Jeu, format: typeof formats[number]) => "/data/observatoire/" + fichier(id, format);

const ofsp = "https://www.priminfo.admin.ch/downloads/gesamtbericht_eu-2027.pdf";
export const sources = {
  frontaliers: [ofsp, "https://www.urssaf.fr/accueil/particulier/travailleur-frontalier-suisse/travail-suisse-declarer-revenus.html",
    "https://www.legifrance.gouv.fr/jorf/article_jo/JORFARTI000055159299"],
  "primes-ue": [ofsp],
  cantons: barometre.source.moyennes.urls,
};
const lecture = /lu le (\d\d)\.(\d\d)\.(\d{4})/.exec(europe.source);
if (!lecture || annee !== 2027 || europe.annee !== annee || barometre.annee !== annee || france.pays !== "FR")
  throw new Error("Vérifier le millésime et les sources de l’observatoire");
const dateUE = `${lecture[3]}-${lecture[2]}-${lecture[1]}`;
export const dates = { frontaliers: PROVISOIRE_VERIFIE_LE, "primes-ue": dateUE, cantons: barometre.source.moyennes.published };
export const publication = "2026-12-26";
export const maj = [publication, ...Object.values(dates), ...historique.releves.map(r => r.date)].sort().at(-1)!;

const classes = ["adulte", "jeune", "enfant"] as const;
const avecSans = ["avec", "sans"] as const;
if (france.assureurs.length !== europe.pays.FR.length) throw new Error("Nombre d’assureurs France incohérent");
for (const a of france.assureurs) {
  const b = europe.pays.FR.find(x => x.no === a.no);
  if (!b || classes.some(c => avecSans.some(k => a[c][k] !== b[c][k])))
    throw new Error("Écart entre simulateur et primes UE pour l’assureur " + a.no);
}

const enfants = [9, 12].map(age => ({ naissance: annee - age, enfant: true }));
const conjoint = { naissance: annee - 38, situation: "sans" } as const;
const profils: Record<string, PersonneFoyer[]> = {
  seul: [],
  couple: [conjoint],
  famille: [conjoint, ...enfants],
  deux_ch: [{ ...conjoint, situation: "suisse", revenu: 40000 }],
  mixte: [{ ...conjoint, situation: "france" }, ...enfants],
};

export const cas = Object.entries(profils).map(([profil, proches]) => {
  const revenu = 60000;
  const personnes = [{ naissance: annee - 40, revenu }, ...proches];
  const { france: fr, lamal, assuresCH, horsChoix } = comparerFoyer(france, { annee, tauxEurChf: change, personnes });
  const cot = fr.detail[0];
  if (fr.chf !== Math.round(fr.eur * change) || horsChoix.length + assuresCH.length !== personnes.length)
    throw new Error("Foyer incomplet ou conversion incohérente " + profil);
  return {
    annee, pays: "FR", profil, personnes: personnes.length, frontaliers: fr.detail.length,
    assures_lamal: assuresCH.length, avec_accident: assuresCH.filter(p => p.accident).length,
    hors_comparaison: horsChoix.length, annee_revenus: annee - 2, revenu_eur: revenu,
    revenu_second_frontalier_eur: fr.detail[1]?.base ?? 0,
    chf_par_eur: change, taux_fr: cot.taux, abattement_eur: cot.abattement,
    provisoire_fr: cot.provisoire.length > 0, verification_fr: dates.frontaliers,
    urssaf_an_eur: fr.eur, urssaf_an_chf: fr.chf, assureurs: lamal.liste.length,
    ecart_min_lamal_moins_urssaf_chf: Math.round(lamal.min * 12) - fr.chf,
    lamal_min_an_chf: Math.round(lamal.min * 12), lamal_mediane_an_chf: Math.round(lamal.mediane * 12),
    lamal_max_an_chf: Math.round(lamal.max * 12),
  };
});

export const primes = Object.keys(europe.pays).sort().flatMap(pays =>
  classes.flatMap(classe => [false, true].map(accident => {
    const liste = offres(europe, pays, classe, accident);
    const s = stats(liste);
    if (!s || new Set(liste.map(o => o.no)).size !== liste.length ||
        liste.some(o => !Number.isFinite(o.mensuel) || o.mensuel <= 0)) throw new Error("Offres invalides " + pays);
    return { annee, pays, classe, accident, assureurs: s.n,
      min_mois_chf: s.min, mediane_mois_chf: s.mediane, max_mois_chf: s.max };
  })));
export const cantons = barometre.cantons.map(({ code, officiel: o }) => ({
  annee, canton: code, adulte_moyenne_mois_chf: o.adulte, annee_precedente: barometre.annee_precedente,
  adulte_precedent_mois_chf: o.adulte_prec, variation_pct: o.variation_pct,
}));
export const lignes = { frontaliers: cas, "primes-ue": primes, cantons };
type Ligne = Record<string, number | string | boolean>;
export function csv(rows: readonly Ligne[]) {
  if (!rows.length) throw new Error("Jeu vide");
  const keys = Object.keys(rows[0]);
  const body = rows.map(row => keys.map(k => {
    const v = row[k];
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "boolean" || (typeof v === "string" && /^[a-zA-Z0-9_-]+$/.test(v))) return String(v);
    throw new Error("Valeur manquante ou inattendue : " + k);
  }).join(","));
  return [keys.join(","), ...body].join("\r\n") + "\r\n";
}
export const meta = {
  frontaliers: { statut: cas[0].provisoire_fr ? "provisoire" : "estimation", territoire: "FR",
    unites: "EUR et CHF par an", methode: "Par foyer, un seul assureur, hors frais de soins. Chaque frontalier cotise séparément. Change illustratif. Écart signé = minimum LAMal annuel arrondi moins cotisation française convertie et arrondie.",
    hypotheses: "Salariés en Suisse sans accident, conjoint inactif et enfants avec accident. Même option pour les deux frontaliers. En cas d’emploi en France, le conjoint et les deux enfants restent hors comparaison." },
  "primes-ue": { statut: "calcul", territoire: "UE/AELE/UK", unites: "CHF par mois",
    methode: "Minimum, médiane non pondérée et maximum des primes OFSP par classe et couverture accidents. Hors réductions dès le troisième enfant." },
  cantons: { statut: "officiel", territoire: cantons.map(c => c.canton).join(", "), unites: "CHF par mois et %",
    methode: "Moyennes adultes OFSP par canton de résidence. Berne exclue, car le relevé régional ne couvre que le Jura bernois." },
};
export const periodes = { frontaliers: String(annee), "primes-ue": String(annee), cantons: barometre.annee_precedente + "/" + annee };
export const verifications = { ...dates, cantons: barometre.source.moyennes.retrieved };
export function json(id: Jeu) {
  return JSON.stringify({ id, annee, version: 1, ...meta[id], reutilisation: "Citer Guide Assurance et les sources. Droits des sources réservés.", auteur: "Guide Assurance", sources: sources[id], date_reference: dates[id],
    publication_jeu: publication, periode: periodes[id], derniere_verification: verifications[id],
    ...(id === "cantons" ? { publication_source: barometre.source.moyennes.published } : {}),
    ...(id === "frontaliers" ? { lecture_primes: dates["primes-ue"] } : {}),
    url: abs(chemins.fr + "#" + id), lignes: lignes[id] }) + "\n";
}
