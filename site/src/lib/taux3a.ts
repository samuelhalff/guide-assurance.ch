/* Taux des comptes 3a relevés sur les pages officielles des banques (data/taux-3a.json, copié dans src/data par
   data/scripts/taux_3a.py fetch --write). Tri : taux de base décroissant, puis nom de la banque. Aucun classement
   éditorial, aucune ligne payée.
   Dates : tirées de l'historique des relevés du lundi (src/data/taux-3a-historique.json, engines/releves-3a.ts), seule
   source des dates affichées. RELEVE_LE est le dernier relevé, même si aucun taux n'a changé ; chaque compte porte la date
   de sa dernière lecture (lu_le) et celle depuis laquelle son taux est inchangé (taux_depuis). */
import { mediane } from "@/lib/engines/statistiques";
import { dateCh } from "@/lib/dates";
export { dateCh };
import D from "@/data/taux-3a.json";
import H from "@/data/taux-3a-historique.json";
import { etatReleves, type ReleveHebdo } from "@/lib/engines/releves-3a";

export type Compte3a = {
  id: string;
  banque: string;
  banque_nom_complet: string;
  produit: string;
  taux: number;
  taux_valable_des: string | null;
  url: string;
  lu_le: string;
  taux_depuis: string;
  affiche_fr: string;
  affiche_en: string;
};

export const ETAT_RELEVES_3A = etatReleves(H.releves as ReleveHebdo[]);
const E = ETAT_RELEVES_3A;
/* Le fichier des taux affichés et le dernier relevé de l'historique doivent concorder (tests/donnees.test.mts) ; si un
   compte diffère, sa date reste celle du fichier des taux. */
const concorde = (c: { id: string; taux: number }) => E.comptes[c.id]?.taux === c.taux;

export const RELEVE_LE: string = E.dernier > D.releve_le ? E.dernier : D.releve_le;
export const PREMIER_RELEVE_3A: string = E.premier;
export const DERNIER_CHANGEMENT_3A: string | null = E.dernierChangement;
export const COMPTES_3A: Compte3a[] = (D.comptes as Omit<Compte3a, "taux_depuis">[])
  .filter((c) => typeof c.taux === "number")
  .map((c) => (concorde(c)
    ? { ...c, lu_le: E.comptes[c.id].verifie_le > c.lu_le ? E.comptes[c.id].verifie_le : c.lu_le, taux_depuis: E.comptes[c.id].depuis }
    : { ...c, taux_depuis: c.lu_le }))
  .sort((a, b) => b.taux - a.taux || a.banque.localeCompare(b.banque, "fr"));

export const TAUX_MIN = Math.min(...COMPTES_3A.map((c) => c.taux));
export const TAUX_MAX = Math.max(...COMPTES_3A.map((c) => c.taux));

export const TAUX_MEDIAN = mediane(COMPTES_3A.map((c) => c.taux));
const inferieurs = COMPTES_3A.filter((c) => c.taux < TAUX_MEDIAN).length;
const egaux = COMPTES_3A.filter((c) => c.taux === TAUX_MEDIAN).length;
export const REPARTITION_3A = {
  inferieurs,
  egaux,
  superieurs: COMPTES_3A.length - inferieurs - egaux,
  auPlus: inferieurs + egaux,
};

export const tauxFr = (t: number) => `${t.toFixed(2).replace(".", ",")} %`;
export const tauxEn = (t: number) => `${t.toFixed(2)}%`;

/* Comptes dont le taux n'a pas été relu au dernier relevé (page illisible ce lundi-là) : le relevé reprend leur dernier taux
   lu, avec sa date. Tout résumé qui donne la date du relevé la complète par reprises3a, pour ne jamais dire lues à cette
   date des banques qui ne l'ont pas été (tests/donnees.test.mts, tests/html-faits.test.mts règle E). */
export const COMPTES_REPRIS_3A: Compte3a[] = COMPTES_3A.filter((c) => c.lu_le < RELEVE_LE);
export function reprises3a(l: "fr" | "en"): string {
  if (!COMPTES_REPRIS_3A.length) return "";
  const x = COMPTES_REPRIS_3A.map((c) => (l === "fr" ? `${c.banque} : taux lu le ${dateCh(c.lu_le)}, repris depuis` : `${c.banque}: rate last read on ${dateCh(c.lu_le)}, carried forward since`));
  return ` (${x.join(l === "fr" ? " ; " : "; ")})`;
}

/* Phrase sur les changements de taux, tirée de l'historique : vraie quel que soit le nombre de relevés. */
export function phraseChangements3a(l: "fr" | "en"): string {
  if (E.premier === E.dernier) return l === "fr" ? `Premier relevé le ${dateCh(E.premier)}.` : `First survey on ${dateCh(E.premier)}.`;
  if (!E.dernierChangement)
    return l === "fr"
      ? `Aucun taux n’a changé depuis notre premier relevé du ${dateCh(E.premier)}.`
      : `No rate has changed since our first survey on ${dateCh(E.premier)}.`;
  return l === "fr"
    ? `Dernier changement de taux constaté au relevé du ${dateCh(E.dernierChangement)}.`
    : `Last rate change seen in the survey of ${dateCh(E.dernierChangement)}.`;
}
