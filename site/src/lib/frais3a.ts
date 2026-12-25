/* Données des frais du 3e pilier (src/data/frais-3a.json) ; règles de tri et de présentation dans lib/engines/frais3a.ts. */
import D from "@/data/frais-3a.json";
import { trierTitres, type FraisCompte, type Titres3a } from "@/lib/engines/frais3a";
import { COMPTES_3A } from "@/lib/taux3a";

export * from "@/lib/engines/frais3a";
export const FRAIS_VERIFIE_LE: string = D.verifie_le;
export const FRAIS_COMPTES = D.comptes as Record<string, FraisCompte>;
export const TITRES_3A: Titres3a[] = trierTitres(D.titres as Titres3a[]);

/* Dates de lecture des frais : la date commune du relevé (verifie_le) et les comptes relus à une autre date, nommés. La
   plus récente de ces dates est celle des frais pour la page (dateModified, Dataset). */
const DATES_LUES = [D.verifie_le, ...Object.values(FRAIS_COMPTES).map((f) => f.lu_le), ...TITRES_3A.map((t) => t.lu_le)].sort();
export const FRAIS_PREMIERE_LECTURE: string = DATES_LUES[0];
export const FRAIS_DERNIERE_LECTURE: string = DATES_LUES[DATES_LUES.length - 1];
const NOMS_BANQUES = Object.fromEntries(COMPTES_3A.map((c) => [c.id, c.banque]));
const dch = (iso: string) => iso.split("-").reverse().join(".");
/* « le 23.11.2026 (BCN : 02.12.2026) » / « on 23.11.2026 (BCN: 02.12.2026) » : jamais une seule date pour des lectures faites
   à des dates différentes. */
export function fraisComptesLus(l: "fr" | "en"): string {
  const autres = Object.entries(FRAIS_COMPTES).filter(([, f]) => f.lu_le !== D.verifie_le).map(([id, f]) => `${NOMS_BANQUES[id] ?? id}${l === "fr" ? " :" : ":"} ${dch(f.lu_le)}`);
  return `${l === "fr" ? "le" : "on"} ${dch(D.verifie_le)}${autres.length ? ` (${autres.join(", ")})` : ""}`;
}
/* Solutions 3a en titres : date de lecture la plus récente de leurs grilles tarifaires. */
export const TITRES_LUS_LE: string = TITRES_3A.map((t) => t.lu_le).sort().pop() ?? D.verifie_le;
/* « le 23.11.2026 » ou, après une relecture partielle, « entre le 23.11.2026 et le 28.12.2026 » : jamais la date la plus
   récente seule pour des grilles lues à des dates différentes. */
export function titresLus(l: "fr" | "en"): string {
  const d = TITRES_3A.map((t) => t.lu_le).sort();
  const [a, b] = [d[0] ?? D.verifie_le, d[d.length - 1] ?? D.verifie_le];
  if (a === b) return `${l === "fr" ? "le" : "on"} ${dch(a)}`;
  return l === "fr" ? `entre le ${dch(a)} et le ${dch(b)}` : `between ${dch(a)} and ${dch(b)}`;
}
