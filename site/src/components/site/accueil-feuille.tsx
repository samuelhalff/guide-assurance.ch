"use client";
import { useEffect, useState } from "react";
import { calculerSaison, SOURCE_SAISON, type Etat } from "@/components/site/saison";
import { outils } from "@/lib/nav";
import { aujourdhuiZurich } from "@/lib/engines/delais";
import { suivre } from "@/lib/analytics";
import type { Locale } from "@/lib/i18n";
import { DEMANDE, TEXTE_RAPPEL } from "@/lib/demande";
import { FormulaireComparer } from "@/components/site/formulaire-comparer";
import { IconeTelephone, LienRappel } from "@/components/demande/lien-rappel";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ESPACE_FINE as N } from "@/lib/nombres";


const TXT = {
  fr: {
    h1: "Comparez vos primes maladie 2027, sans faux pas",
    intro: "Avec votre NPA et votre année de naissance, vous obtenez les primes 2027 des caisses actives dans votre région, de la plus basse à la plus haute.",
    form: "Comparer les primes 2027",
    voir: "Voir les primes",
    integrite: "Le site n’affiche aucune publicité et aucun assureur ne paie pour l’ordre des résultats. Les primes 2027 sont celles approuvées par l’OFSP, et le calcul se fait dans votre navigateur.",
  },
  en: {
    h1: "Compare your 2027 health insurance premiums",
    intro: "With your postcode and year of birth, you get the 2027 premiums of the insurers active in your region, from lowest to highest.",
    form: "Compare 2027 premiums",
    voir: "See the premiums",
    integrite: "The site shows no ads, and no insurer pays for the order of the results. The premiums are the 2027 premiums approved by the FOPH, and the calculation runs in your browser.",
  },
} as const;

const MOIS_FR = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const MOIS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/* Encadré saisonnier, factuel, sans compte à rebours (research/05). Le HTML statique porte l'état du jour du build ;
   il est recalculé au chargement, avec le jour de Zurich (jamais la date locale du visiteur). */
function Saison({ initial, locale, mode }: { initial: Etat; locale: Locale; mode: "lamal" | "pilier" }) {
  const OUTILS = outils(locale);
  const [etat, setEtat] = useState<Etat>(initial);
  useEffect(() => setEtat(calculerSaison(aujourdhuiZurich())), []);
  if (etat.mode !== mode) return null;
  if (etat.mode === "pilier")
    return locale === "en" ? (
      <p className="saison">
        A pillar 3a payment can be deducted from your taxable income for {etat.annee} up to the applicable limit if it is credited to your 3a account or policy by <strong>31 December {etat.annee}</strong> at the latest. <span className="src-saison">Source: <a href={SOURCE_SAISON.pilier} rel="noopener">Federal Tax Administration, circular 18a</a></span>
      </p>
    ) : (
      <p className="saison">
        Un versement 3a se déduit de votre revenu imposable de {etat.annee} dans la limite du plafond applicable s’il est crédité sur votre compte ou votre police 3a au plus tard le <strong>31 décembre {etat.annee}</strong>. <span className="src-saison">Source{N}: <a href={SOURCE_SAISON.pilier} rel="noopener">AFC, circulaire 18a</a></span>
      </p>
    );
  return locale === "en" ? (
    <p className="saison" id="saison">
      To change insurer for next year, your cancellation must reach your current insurer by <strong>{etat.dl.jour} {MOIS_EN[etat.dl.mois - 1]} {etat.annee}</strong>. <a href={OUTILS.lettre}>Prepare my letter</a> <span className="src-saison">Source: <a href={SOURCE_SAISON.lamal} rel="noopener">Fedlex (LAMal, art. 7)</a></span>
    </p>
  ) : (
    <p className="saison" id="saison">
      Pour changer de caisse l’an prochain, votre résiliation doit parvenir à votre caisse actuelle au plus tard le <strong>{etat.dl.jour} {MOIS_FR[etat.dl.mois - 1]} {etat.annee}</strong>. <a href={OUTILS.lettre}>Préparer ma lettre</a> <span className="src-saison">Source{N}: <a href={SOURCE_SAISON.lamal} rel="noopener">Fedlex (LAMal, art. 7)</a></span>
    </p>
  );
}

/* Formulaire de la tête : le formulaire court partagé avec les pages santé (formulaire-comparer.tsx), libellés de l'accueil. */
function FormComparer({ locale }: { locale: Locale }) {
  const t = TXT[locale];
  return <FormulaireComparer locale={locale} idBase="ac" evenement="comparateur_accueil" libelles={{ form: t.form, voir: t.voir }} />;
}

/* Tête de l'accueil : l'image (passée en enfants, rendue côté serveur) et le cartouche avec le formulaire du comparateur. */
export function AccueilFeuille({ cartes, saisonInitiale, locale = "fr" }: { cartes: React.ReactNode; saisonInitiale: Etat; locale?: Locale }) {
  const t = TXT[locale];
  return (
    <div className="feuille" id="feuille">
      {cartes}
      <div className="cartouche">
        <h1>{t.h1}</h1>
        <p className="intro">{t.intro}</p>
        <FormComparer locale={locale} />
        <p className="garantie">
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
            <path d="M5 9V6a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <rect x="3" y="9" width="14" height="10" rx="1.5" fill="currentColor" />
          </svg>
          <span>{t.integrite}</span>
        </p>
        <p className="rappel-accueil">
          <IconeTelephone size={18} />
          <span>
            {TEXTE_RAPPEL[locale].accueilQ}{" "}
            <a href={DEMANDE[locale]}>{locale === "fr" ? "Demander un rappel en 3 étapes" : "Request a call back in 3 steps"}</a>
            {locale === "fr" ? " ou utiliser le " : " or use the "}
            <LienRappel locale={locale} emplacement="accueil">{locale === "fr" ? "formulaire court" : "short form"}</LienRappel>.
            {locale === "fr" ? " Un seul courtier partenaire vous rappelle, gratuitement et sans engagement." : " One partner broker calls you back, free of charge and with no obligation."}
          </span>
        </p>
        <Saison mode="lamal" initial={saisonInitiale} locale={locale} />
        {/* Source des primes du cartouche ; la source de l'encadré saisonnier suit son état (LAMal en automne, AFC en décembre). */}
        <p className="pied-cartouche">
          {locale === "en" ? "Source: " : `Source${N}: `}
          <a href={locale === "en" ? "https://www.priminfo.admin.ch/" : "https://www.priminfo.admin.ch/fr/praemien"} rel="noopener">{locale === "en" ? "FOPH (2027 premiums, priminfo.admin.ch)" : "OFSP (primes 2027, priminfo.admin.ch)"}</a>
        </p>
      </div>
    </div>
  );
}

/* Situations, juste sous le formulaire du comparateur : l'entrée des frontaliers, des nouveaux arrivants, de la
   prévoyance et des entreprises, qui comptent toute l'année (la saison LAMal finit le 30 novembre). Chaque ligne
   reprend un fait déjà publié sur la page visée. */
export type Situation = "frontaliers" | "arrivee" | "prevoyance" | "entreprises";
type Option = { value: Situation; label: string; detail: string; href: string };
const SITUATIONS: Record<Locale, Option[]> = {
  fr: [
    { value: "frontaliers", label: "Je vis en France, je travaille en Suisse", detail: "Si vous êtes suisse ou ressortissant de l’UE, vous avez trois mois pour choisir entre la LAMal et l’assurance française. Ce choix en principe définitif couvre les proches à charge. Un conjoint frontalier choisit pour lui-même. Autres nationalités, dont AELE et Royaume-Uni : règles particulières (OFSP).", href: "/frontaliers/" },
    { value: "arrivee", label: "Je viens d’arriver en Suisse", detail: "Vous avez trois mois pour vous affilier à une caisse maladie, et la couverture remonte au jour de votre arrivée.", href: "/nouveaux-arrivants/" },
    { value: "prevoyance", label: "Je prépare mon 3e pilier", detail: "En 2027, vous pouvez verser jusqu’à 7\u202f373 francs sur votre 3a si vous avez une caisse de pension.", href: "/3e-pilier/" },
    { value: "entreprises", label: "J’assure mon entreprise", detail: "L’assurance accidents (LAA) est obligatoire pour tout le personnel, la LPP en 2027 au-delà de 23\u00a0040\u00a0francs de salaire annuel (OFAS, chiffres clés 2027).", href: "/entreprises/" },
  ],
  en: [
    { value: "frontaliers", label: "I live in France, I work in Switzerland", detail: "Swiss and EU nationals have three months to choose between LAMal and French insurance. The choice is generally final and covers dependants. A cross-border spouse chooses separately. Special rules apply to other nationalities, including EFTA and UK nationals (FOPH).", href: "/en/cross-border-workers/" },
    { value: "arrivee", label: "I’ve just arrived in Switzerland", detail: "You have three months to join a health insurer, and your cover goes back to the day you arrived.", href: "/en/moving-to-switzerland/" },
    { value: "prevoyance", label: "I’m planning my pillar 3a", detail: "In 2027 you can pay up to CHF 7,373 into pillar 3a if you have a pension fund.", href: "/en/pillar-3a/" },
    { value: "entreprises", label: "I’m insuring my business", detail: "LAA accident cover is compulsory for all staff, and in 2027 LPP coverage applies above an annual salary of CHF\u00a023,040 (FSIO, 2027 key figures).", href: "/en/business/" },
  ],
};

export function AccueilSituations({ locale = "fr", saisonInitiale }: { locale?: Locale; saisonInitiale: Etat }) {
  const isEn = locale === "en";
  return (
    <section className="situations" id="situations" aria-labelledby="situations-titre">
      <div className="wrap">
        <h2 className="situations-titre" id="situations-titre">{isEn ? "Another situation?" : `Une autre situation${N}?`}</h2>
        <ul className="situations-liste">
          {SITUATIONS[locale].map((o) => (
            <li key={o.value}>
              <a href={o.href} onClick={() => suivre("situation_choisie", { situation: o.value }, true)}>
                <Card size="sm" className="h-full">
                  <CardHeader>
                    <CardTitle>{o.label}</CardTitle>
                    <CardDescription>{o.detail}</CardDescription>
                    <CardAction>
                      <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                        <path d="M4 10h11M11 5l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" />
                      </svg>
                    </CardAction>
                  </CardHeader>
                </Card>
              </a>
            </li>
          ))}
        </ul>
        <Saison mode="pilier" initial={saisonInitiale} locale={locale} />
      </div>
    </section>
  );
}
