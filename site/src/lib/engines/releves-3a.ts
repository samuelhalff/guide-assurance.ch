/* État des relevés hebdomadaires des taux 3a, tiré de l'historique (data/taux-3a-historique.json) : seule source des
   dates affichées. Fonctions pures, testées par tests/donnees.test.mts.
   - dernier : date du dernier relevé (le contrôle du lundi), même quand aucun taux n'a changé ;
   - verifie_le : date à laquelle le taux de chaque banque a été lu pour la dernière fois (une banque illisible une semaine
     garde son dernier taux vérifié, avec sa date, champ lu_le du relevé) ;
   - depuis : premier relevé d'une suite ininterrompue au même taux, jusqu'au dernier relevé ; change = ce taux diffère
     d'un relevé antérieur (sinon il est le même depuis le premier relevé) ;
   - dernierChangement : le plus récent de ces changements, null si aucun taux n'a changé depuis le premier relevé. */

export type CompteReleve = { id: string; taux: number; lu_le?: string | null };
export type ReleveHebdo = { date: string; comptes: CompteReleve[] };
export type EtatCompte3a = { taux: number; verifie_le: string; depuis: string; change: boolean };
export type EtatReleves3a = { premier: string; dernier: string; dernierChangement: string | null; comptes: Record<string, EtatCompte3a> };

export function etatReleves(releves: readonly ReleveHebdo[]): EtatReleves3a {
  const tri = [...releves].sort((a, b) => a.date.localeCompare(b.date));
  if (!tri.length) throw new Error("Historique des taux 3a vide");
  const der = tri[tri.length - 1];
  const comptes: Record<string, EtatCompte3a> = {};
  for (const c of der.comptes) {
    let depuis = der.date;
    let change = false;
    for (let i = tri.length - 2; i >= 0; i--) {
      const x = tri[i].comptes.find((y) => y.id === c.id);
      if (!x) break;
      if (x.taux !== c.taux) { change = true; break; }
      depuis = tri[i].date;
    }
    comptes[c.id] = { taux: c.taux, verifie_le: c.lu_le ?? der.date, depuis, change };
  }
  const changes = Object.values(comptes).filter((c) => c.change).map((c) => c.depuis).sort();
  return { premier: tri[0].date, dernier: der.date, dernierChangement: changes.length ? changes[changes.length - 1] : null, comptes };
}
