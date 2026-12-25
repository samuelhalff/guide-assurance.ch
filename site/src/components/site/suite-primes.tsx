import { LienRappel } from "@/components/demande/lien-rappel";
import { TEXTE_CTA } from "@/lib/demande";
import type { Locale } from "@/lib/i18n";
import { outils } from "@/lib/nav";

/* Le rappel court est distinct de la demande d’offres qui reprend le profil du comparateur. */
export function SuitePrimes({ locale, emplacement }: { locale: Locale; emplacement: "accueil" | "comparateur" }) {
  const fr = locale === "fr";
  const t = TEXTE_CTA[locale];
  return (
    <aside className="suite-primes" aria-label={fr ? "Après la comparaison" : "After comparing premiums"}>
      <div>
        <a href={outils(locale).subsides}>{fr ? "Estimer mon subside et ma prime nette" : "Estimate my subsidy and net premium"}</a>
        <p>{fr ? "Utilisez la prime de l’offre comparée pour estimer ce qui reste à payer dans votre canton." : "Enter the premium you found to estimate how much you would pay in your canton."}</p>
      </div>
      <div>
        <LienRappel locale={locale} emplacement={emplacement} sujet="sante">{t.bouton}</LienRappel>
        <p>{fr ? "Un doute sur la franchise ou le modèle ?" : "Unsure about the deductible or model?"} {t.rassurance}</p>
      </div>
    </aside>
  );
}
