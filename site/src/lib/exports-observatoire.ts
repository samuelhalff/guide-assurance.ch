/* Construction au seul moment de l'export statique. Les gros fichiers restent hors du code client. */
import * as C from "./engines/communes-3a.ts";
import * as I from "./engines/impot3a.ts";
import * as R from "./engines/regions-primes.ts";
import * as P from "./engines/primes.ts";
import * as H from "./engines/historique-3a.ts";
import { abs } from "./site.ts";

const lecture = /(\d{2})\.(\d{2})\.(\d{4})/.exec(R.SOURCE_PRIMES);
if (!lecture) throw new Error("Date de lecture des primes manquante");
const archivesDates = H.pointsPublies().map(p => p.date_archive).sort();
const historiqueUrl = abs("/3e-pilier/taux-3a/historique/");
const romandie = "GE, VD, VS, FR, NE, JU et Jura bernois";
export const references = {
  "primes-2027-regions": {
    periode: String(P.ANNEE), territoire: romandie,
    date_reference: lecture[3] + "-" + lecture[2] + "-" + lecture[1],
    sources: [R.SOURCE_REGIONS.url, "https://www.priminfo.admin.ch/"],
  },
  "economie-impot-3a-communes-2026": {
    periode: String(I.ANNEE_FISCALE), territoire: romandie, date_reference: I.DONNEES.lu_le,
    sources: [abs("/3e-pilier/economie-impot/communes/")],
  },
  "taux-3a-historique": {
    periode: H.PREMIER + "/" + H.DERNIER, territoire: "CH", date_reference: H.DERNIER,
    sources: [historiqueUrl, abs("/3e-pilier/taux-3a/")],
  },
  "taux-3a-archives": {
    periode: archivesDates[0] + "/" + archivesDates.at(-1), territoire: "CH", date_reference: H.ARCHIVES_GENERE_LE,
    sources: [historiqueUrl, "https://web.archive.org/"],
  },
} as const;
function regions() {
  return {
    statut: "statistiques calculées sur les primes approuvées", annee: P.ANNEE,
    ...references["primes-2027-regions"], source_primes: R.SOURCE_PRIMES,
    unites: "CHF par mois, franchise en CHF par an",
    methode: "Profils du CSV. Une offre par produit disponible. Moyennes OFSP sur toute la région, y compris pour Berne 2.",
    lignes: R.REGIONS.map(r => ({
      canton: r.canton, region: r.region, territoire: r.communes.length === r.communesRegionEntiere ? "complet" : "partiel",
      communes: r.communes.map(([nom, no_ofs]) => ({ nom, no_ofs })),
      chef_lieu: r.chefLieu, population_2024: r.population, moyenne_ofsp_chf: r.primeMoyenneOfsp,
      profils: r.profils.map(p => ({
        classe_age: p.classe, franchise_chf: p.franchise, accident: p.accident,
        min_chf: p.min, q1_chf: p.q1, mediane_chf: p.mediane, q3_chf: p.q3, max_chf: p.max, moyenne_chf: p.moyenne,
        offres: P.offres(R.DONNEES_CANTONS[r.canton], { region: r.region, classe: p.classe, franchise: p.franchise, accident: p.accident })
          .offres.map(o => ({ assureur: o.assureur, produit: o.produit, modele: o.type, prime_chf: o.mensuel })),
      })),
    })),
  };
}

function communes() {
  return {
    statut: "estimation", annee: I.ANNEE_FISCALE, derniere_verification: I.DONNEES.lu_le,
    ...references["economie-impot-3a-communes-2026"], source_fiscale: I.DONNEES.source,
    unites: "CHF par an", profil: C.PROFIL_TYPE,
    methode: "Différence de l’impôt fédéral, cantonal et communal avant et après le versement.",
    lignes: I.CANTONS.flatMap(canton => C.table(canton).lignes.map(l => ({
      canton, commune: l.commune, no_ofs: l.bfs, coefficient_communal: I.trouverCommune(canton, l.commune)!.coefficient,
      impot_avant_chf: l.avant, impot_apres_chf: l.apres, economie_chf: l.economie,
      economie_ifd_chf: l.economieIfd, economie_canton_commune_chf: l.economieCantonCommune,
    }))),
  };
}

function historique() {
  return {
    statut: "par observation", debut: H.PREMIER, fin: H.DERNIER, unites: "% par an",
    ...references["taux-3a-historique"],
    methode: "Taux de base. Une valeur reprise conserve la date de sa dernière lecture.",
    lignes: H.RELEVES.flatMap(r => r.comptes.map(c => ({
      date_releve: r.date, id_compte: c.id, banque: c.banque, taux_pct: c.taux, taux_valable_des: c.taux_valable_des,
      statut: c.lu_le ? "repris" : "verifie", lu_le: c.lu_le ?? r.date,
    }))),
  };
}

function archives() {
  return {
    ...references["taux-3a-archives"],
    statut: "archives", extraction: H.ARCHIVES_GENERE_LE, unites: "% par an",
    methode: "Copies archivées identifiables, points ambigus exclus, sans interpolation.",
    lignes: H.pointsPublies().map(p => ({
      date_copie_archivee: p.date_archive, id_compte: p.id, banque: p.banque, taux_mentionne_pct: p.taux,
      taux_valable_des: p.taux_valable_des, recommandation: H.recommandation(p),
      url_copie_archivee: p.url_archive, url_page_originale: p.url_originale,
    })),
  };
}

export const complements = {
  "primes-2027-regions": regions,
  "economie-impot-3a-communes-2026": communes,
  "taux-3a-historique": historique,
  "taux-3a-archives": archives,
};
