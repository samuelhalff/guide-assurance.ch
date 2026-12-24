/* Demande envoyée par le bloc « Recevoir des offres » du comparateur de primes (porte « sante ») : un seul constructeur,
   dont les clés de profil sont celles annoncées au visiteur (champs-transmis.ts, vérifié par tests/demande-envoi.test.mts). */
import { ecrireProfilPrime, type ProfilPrime } from "@shared/demande/details";
import type { Demande } from "@shared/demande/schema";
import { profilsTransmissibles } from "./demande-envoi.ts";

export type ProfilComparateur = { npa: string; personnes: ProfilPrime[] };
export type DemandeProfil = Pick<Demande, "porte" | "besoin" | "residence" | "details">;

/* null : aucune personne que le contrat accepte (le bloc l'explique au lieu d'envoyer une demande refusée).
   La résidence en Suisse n'est jamais supposée : elle ne part que si le visiteur a coché « J’habite en Suisse »
   (`habiteSuisse`) ; sans elle, le contrat refuse la demande (profil requis) et le bloc ne l'envoie pas. */
export function demandeComparateur(
  profil: ProfilComparateur,
  { habiteSuisse = false, maintenant = new Date() }: { habiteSuisse?: boolean; maintenant?: Date } = {},
): { demande: DemandeProfil | null; exclus: ProfilPrime[] } {
  const { transmis, exclus } = profilsTransmissibles(profil.personnes, maintenant);
  if (!transmis.length) return { demande: null, exclus };
  return {
    demande: {
      porte: "sante",
      besoin: ["lamal"],
      ...(habiteSuisse ? { residence: { livesInSwitzerland: true as const, npa: profil.npa, birthYear: transmis[0].annee, householdSize: Math.min(4, transmis.length) } } : {}),
      details: { comparateur: transmis.map(ecrireProfilPrime) },
    },
    exclus,
  };
}

/* Le bloc « Recevoir des offres » existe-t-il pour ce profil ? Même calcul que la demande (personnes transmissibles). */
export const offreComparateurPossible = (profil: ProfilComparateur, maintenant = new Date()) => profilsTransmissibles(profil.personnes, maintenant).transmis.length > 0;
