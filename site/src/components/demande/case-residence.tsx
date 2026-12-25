import { Case } from "@/components/controle-case";
import { Erreur } from "@/components/demande/formulaire-demande";
import { RESSOURCES_HORS_SUISSE, TEXTE_RESIDENCE } from "@/lib/eligibilite-rappel";

/* Case « J’habite en Suisse » des demandes courtes (formulaire « Être rappelé », bloc d'offres du comparateur, assistant) :
   seule source de la résidence déclarée (refusResidence, lib/eligibilite-rappel.ts). `requise` : sujet au public surtout
   en France ou demande qui transmet un profil ; la condition est dite avant la case, et tant qu'elle n'est pas cochée,
   les ressources du site pour qui habite en France sont proposées (`ressources`). */
export function CaseResidence({
  locale,
  id,
  checked,
  onChange,
  requise,
  ressources = requise,
  erreur,
}: {
  locale: "fr" | "en";
  id: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  requise: boolean;
  ressources?: boolean;
  erreur?: string;
}) {
  const t = TEXTE_RESIDENCE[locale];
  return (
    <div className="residence-rappel" data-requise={requise || undefined}>
      {requise ? <p className="aide">{t.condition}</p> : null}
      <Case className="case-demande" caseClassName="size-[22px]" name="habite-suisse" required={requise} checked={checked} onChange={onChange} invalid={!!erreur} describedBy={erreur ? `${id}-err` : undefined}>
        {t.confirmer}
      </Case>
      <Erreur id={`${id}-err`} msg={erreur} />
      {ressources && !checked ? (
        <>
          <p className="aide">{t.france}</p>
          <ul className="aide">
            {RESSOURCES_HORS_SUISSE[locale].map((r) => (
              <li key={r.href}><a href={r.href}>{r.texte}</a></li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
