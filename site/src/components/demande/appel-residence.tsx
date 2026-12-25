import { RESSOURCES_HORS_SUISSE, TEXTE_RESIDENCE, lienDemande } from "@/lib/demande";

/* À la place de « Comparer avec un conseiller » sur les parcours dont le public habite surtout en France
   (lib/demande.ts, rappelSousCondition) : la condition de résidence d'abord, puis les ressources du site, et le
   formulaire seulement pour qui habite en Suisse. `ici` : adresse de la page, retirée des ressources proposées. */
export function AppelResidence({ locale = "fr", ici, onClick }: { locale?: "fr" | "en"; ici?: string; onClick?: () => void }) {
  const t = TEXTE_RESIDENCE[locale];
  const ressources = RESSOURCES_HORS_SUISSE[locale].filter((r) => r.href !== ici);
  return (
    <div className="cta-demande cta-residence">
      <p><strong>{t.condition}</strong></p>
      <p>{t.france}</p>
      <ul>
        {ressources.map((r) => (
          <li key={r.href}><a href={r.href}>{r.texte}</a></li>
        ))}
      </ul>
      <p className="cta-rappel">
        {t.suisseQ} <a href={lienDemande(locale, "frontaliers")} onClick={onClick}>{t.suisseLien}</a>
      </p>
    </div>
  );
}
