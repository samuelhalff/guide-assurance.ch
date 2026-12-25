/* Réserve sur les chiffres français provisoires du simulateur frontalier, tirée du moteur (taux, PASS, liste des points
   provisoires, date de vérification) : affichée à côté du simulateur, dans le résultat et dans llms.txt, jamais seulement
   dans la FAQ. Aucune réserve quand l'année n'a plus de point provisoire. */
import { PASS, PROVISOIRE, PROVISOIRE_VERIFIE_LE, TAUX } from "@/lib/engines/frontaliers";
import { dateLongue } from "@/lib/i18n";
import { nombre } from "@/lib/nombres";

export function reserveProvisoire(annee: number, l: "fr" | "en"): string | null {
  if (!(PROVISOIRE[annee] ?? []).length) return null;
  const taux = Math.round(TAUX[annee] * 1000) / 10;
  const abattement = Math.round(0.25 * PASS[annee]);
  const le = dateLongue(PROVISOIRE_VERIFIE_LE, l);
  return l === "fr"
    ? `Côté français, le taux de ${nombre(taux, 0, "fr")} % et l’abattement de ${nombre(abattement, 0, "fr")} € (25 % du plafond de la sécurité sociale ${annee}) sont encore provisoires au ${le}, date de notre dernière vérification : la loi de financement de la sécurité sociale pour ${annee} n’était pas promulguée et l’arrêté du plafond pas encore paru.`
    : `On the French side, the ${nombre(taux, 0, "en")}% rate and the €${nombre(abattement, 0, "en")} allowance (25% of the ${annee} social security ceiling) are still provisional as of ${le}, the date of our last check: the ${annee} social security financing act had not been enacted and the order setting the ceiling had not yet been published.`;
}
