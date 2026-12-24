/* Demande envoyée par le bloc « Recevoir des offres » du comparateur de primes (porte « sante ») : un seul constructeur,
   dont les clés de profil sont celles annoncées au visiteur (champs-transmis.ts, vérifié par tests/demande-envoi.test.mts). */
import { ecrireProfilPrime, type ProfilPrime } from "@shared/demande/details";
import type { Demande } from "@shared/demande/schema";
import { profilsTransmissibles } from "./demande-envoi.ts";

export type ProfilComparateur = { npa: string; personnes: ProfilPrime[] };
export type DemandeProfil = Pick<Demande, "porte" | "besoin" | "residence" | "details">;

/* null : aucune personne que le contrat accepte (le bloc l'explique au lieu d'envoyer une demande refusée). */
export function demandeComparateur(profil: ProfilComparateur, maintenant = new Date()): { demande: DemandeProfil | null; exclus: ProfilPrime[] } {
  const { transmis, exclus } = profilsTransmissibles(profil.personnes, maintenant);
  if (!transmis.length) return { demande: null, exclus };
  return {
    demande: {
      porte: "sante",
      besoin: ["lamal"],
      residence: { livesInSwitzerland: true, npa: profil.npa, birthYear: transmis[0].annee, householdSize: Math.min(4, transmis.length) },
      details: { comparateur: transmis.map(ecrireProfilPrime) },
    },
    exclus,
  };
}
