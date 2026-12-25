/* Réserve sur les chiffres français provisoires du simulateur frontalier, tirée du moteur (taux, PASS, liste des points
   provisoires, date de vérification) : affichée à côté du simulateur, dans le résultat et dans llms.txt, jamais seulement
   dans la FAQ. Aucune réserve quand l'année n'a plus de point provisoire. */
import { PASS, PROVISOIRE, PROVISOIRE_VERIFIE_LE, TAUX } from "@/lib/engines/frontaliers";
import { dateLongue } from "@/lib/i18n";
import { nombre } from "@/lib/nombres";
import EU from "@/data/primes-eu-fr-2027.json";

export function reserveProvisoire(annee: number, l: "fr" | "en"): string | null {
  if (!(PROVISOIRE[annee] ?? []).length) return null;
  const taux = Math.round(TAUX[annee] * 1000) / 10;
  const abattement = Math.round(0.25 * PASS[annee]);
  const le = dateLongue(PROVISOIRE_VERIFIE_LE, l);
  return l === "fr"
    ? `Côté français, le taux de ${nombre(taux, 0, "fr")} % et l’abattement de ${nombre(abattement, 0, "fr")} € (25 % du plafond de la sécurité sociale ${annee}) sont encore provisoires au ${le}, date de notre dernière vérification : la loi de financement de la sécurité sociale pour ${annee} n’était pas promulguée et l’arrêté du plafond pas encore paru.`
    : `On the French side, the ${nombre(taux, 0, "en")}% rate and the €${nombre(abattement, 0, "en")} allowance (25% of the ${annee} social security ceiling) are still provisional as of ${le}, the date of our last check: the ${annee} social security financing act had not been enacted and the order setting the ceiling had not yet been published.`;
}

/* Source de l'exemple chiffré du foyer frontalier (primes LAMal 2027 des résidents en France) : fichier Prämien_EU de
   l'OFSP, avec la date de mise à jour lue dans src/data/primes-eu-fr-2027.json. Le build échoue si la date manque. */
const M = /mise à jour du (\d\d)\.(\d\d)\.(\d{4})/.exec(EU.source);
if (!M) throw new Error("primes-eu-fr-2027.json : date de mise à jour absente de « source »");
export const DATE_PRIMES_UE_FR = `${M[3]}-${M[2]}-${M[1]}`;
export const sourceExempleFoyer = (l: "fr" | "en") =>
  l === "fr"
    ? `source : OFSP, primes 2027 des résidents de l’UE (fichier Prämien_EU du ${dateLongue(DATE_PRIMES_UE_FR, "fr")}, priminfo.admin.ch)`
    : `source: FOPH, 2027 premiums for EU residents (Prämien_EU file of ${dateLongue(DATE_PRIMES_UE_FR, "en")}, priminfo.admin.ch)`;
export const remplacementsFrontaliers = (l: "fr" | "en"): Record<string, string> => ({
  "{{SOURCE_EXEMPLE_FOYER}}": sourceExempleFoyer(l),
});
