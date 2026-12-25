import { buttonVariants } from "@/components/ui/button";
import { Marque } from "@/components/site/logo";
import { ThemeToggle } from "@/components/site/theme-toggle";
import { SiteMenu } from "@/components/site/site-menu";
import { nav, type Rubrique } from "@/lib/nav";
import { DICT, type Locale } from "@/lib/i18n";
import { TEXTE_RAPPEL } from "@/lib/demande";
import { rappelSousCondition } from "@/lib/eligibilite-rappel";
import { IconeTelephone, LienRappel } from "@/components/demande/lien-rappel";

/* Tête : une ligne (62 px, 68 px sur les outils, 58 px sous 820 px).
   Au-dessus de 820 px : navigation, EN (FR en anglais), thème. En dessous : EN et Menu (panneau latéral).
   `altPath` : la même page dans l'autre langue (accueil de l'autre langue par défaut).
   Noms accessibles = texte visible (WCAG 2.5.3) : pas d'aria-label sur la marque, « Être rappelé » ni EN ; quand
   seule l'icône du rappel reste, le libellé long est masqué visuellement (site.css), pas retiré.
   « Être rappelé » : partout sauf `rappel={false}` (page de remerciement) et sur les pages dont le public habite surtout
   en France (lib/eligibilite-rappel.ts : rubrique `current` ou `sujet` de la page), où la condition de résidence passe
   d'abord ; les formulaires ont leur propre tête. */
export function SiteHeader({ current, locale = "fr", altPath, rappel = true, sujet }: { current?: Rubrique; locale?: Locale; altPath?: string; rappel?: boolean; sujet?: string }) {
  const t = DICT[locale];
  const offreRappel = rappel && !rappelSousCondition(current) && !rappelSousCondition(sujet);
  const autre = altPath ?? (locale === "fr" ? "/en/" : "/");
  return (
    <header className="tete">
      <div className="wrap">
        <Marque locale={locale} />
        <nav className="nav" aria-label={t.navPrincipale}>
          {nav(locale).map((l) => (
            <a key={l.id} href={l.href} aria-current={current === l.id ? "page" : undefined}>
              {l.court ? (
                <>
                  <span className="nav-long">{l.label}</span>
                  <span className="nav-court">{l.court}</span>
                </>
              ) : (
                l.label
              )}
            </a>
          ))}
        </nav>
        <div className="tete-droite">
          {offreRappel ? (
            <LienRappel locale={locale} emplacement="tete" className="rappel-tete">
              <IconeTelephone size={17} />
              <span className="rappel-long">{TEXTE_RAPPEL[locale].tete}</span>
              <span className="rappel-court">{TEXTE_RAPPEL[locale].teteCourt}</span>
            </LienRappel>
          ) : null}
          {/* Chaque langue a sa propre mise en page racine : rechargement complet voulu */}
          <a data-slot="button" className={buttonVariants({ variant: "commande", size: "commande" })} href={autre} lang={t.autreLangue.lang} hrefLang={t.autreLangue.lang}>
            {t.autreLangue.court}
            <span className="sr-only"> ({t.autreLangue.long})</span>
          </a>
          <span className="theme-tete"><ThemeToggle lang={locale} /></span>
          <SiteMenu current={current} locale={locale} />
        </div>
      </div>
    </header>
  );
}
