import { calendrierLamal, jours as joursEntre } from "../../lib/engines/delais.ts";

/* dl : jour et mois (1 à 12) de la date de réception, telle que la calcule src/lib/engines/delais.ts (un 30 novembre
   tombé un week-end ou un jour férié devient le jour ouvrable qui précède). Nombres seulement : l'état passe du serveur au client. */
export type Etat = { mode: "lamal"; jours: number; annee: number; dl: { jour: number; mois: number } } | { mode: "pilier"; annee: number } | { mode: "masque" };

/* Saison : résiliation LAMal de septembre jusqu'à la date de réception du changement au 1er janvier, 3e pilier en
   décembre (versement crédité au plus tard le 31.12), masqué le reste de l'année. Après la date de réception, jamais
   l'encadré LAMal : le délai est passé. */
export function calculerSaison(d: Date): Etat {
  const today = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const y = today.getFullYear();
  const m = today.getMonth();
  const { janvier } = calendrierLamal(today);
  if (m >= 8 && m <= 10 && janvier.dl.getFullYear() === y)
    return { mode: "lamal", jours: joursEntre(today, janvier.dl), annee: y, dl: { jour: janvier.dl.getDate(), mois: janvier.dl.getMonth() + 1 } };
  if (m === 11) return { mode: "pilier", annee: y };
  return { mode: "masque" };
}
