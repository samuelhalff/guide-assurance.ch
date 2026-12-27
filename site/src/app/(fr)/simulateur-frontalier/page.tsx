import Link from "next/link";
import { Exemples } from "@/components/donnees/observatoire";
import { chemins } from "@/lib/observatoire";
import { PHRASE_PRIVEE_FRONTALIER } from "@/lib/champs-transmis";
import { reserveCourte, reserveProvisoire } from "@/lib/frontalier-reserve";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { JsonLd } from "@/components/site/json-ld";
import { BandeConfiance } from "@/components/site/bande-confiance";
import { PartagerOutil } from "@/components/site/partager-outil";
import { SimulateurFrontalier } from "@/components/outils/simulateur-frontalier";
import { citationsFrontalier, FrontalierOption } from "@/components/outils/frontalier-option";
import { pageMetadata } from "@/lib/metadata";
import { ORG_ID, WEBSITE_ID, breadcrumbLd, faqLd, graph, type Miette } from "@/lib/jsonld";
import { FaqSections, faqOutilLd, type FaqOutil } from "@/components/site/faq-sections";
import { abs } from "@/lib/site";
import { DATE_PAGE } from "@/lib/donnees";
import { dateLongue } from "@/lib/i18n";
import { OUTILS } from "@/lib/nav";

/* Chiffres français provisoires : dits à côté du simulateur, pas seulement dans la FAQ. */
const RESERVE = reserveProvisoire(2027, "fr");
const COURTE = reserveCourte(2027, "fr");
const PATH = OUTILS.simulateur;
const URL_ = abs(PATH);
const TITRE = "Frontalier : LAMal ou assurance française ? Simulateur 2027";
const SOURCES = "les chiffres officiels de l’Urssaf et de l’OFSP. Le taux et l’abattement français pour 2027 restent provisoires.";
const DESCRIPTION =
  "Comparez LAMal et cotisation française pour 2027 avec les chiffres officiels de l’Urssaf et de l’OFSP. Taux et abattement français provisoires.";

export const metadata: Metadata = pageMetadata({ title: TITRE, description: DESCRIPTION, path: PATH });

const MIETTES: Miette[] = [
  { name: "Accueil", href: "/" },
  { name: "Frontaliers", href: "/frontaliers/" },
  { name: "LAMal ou assurance française" },
];

/* Questions affichées sous l'outil, reprises telles quelles dans le JSON-LD (FAQPage). */
const FAQ: FaqOutil[] = [
  {
    q: "Combien de temps ai-je pour choisir entre LAMal et assurance française ?",
    a: ["Ressortissant suisse ou de l’UE, vous disposez de trois mois à compter du début de votre travail en Suisse (ou de votre installation en France). Pour les autres nationalités, dont l’AELE et le Royaume-Uni, des règles particulières s’appliquent (OFSP). Le formulaire « Choix du système », une fois tamponné par votre CPAM, est à envoyer vous-même au service de l’assurance maladie de Genève ou à l’OVAM (Vaud), car la CPAM ne le transmet pas."],
    src: <>Sources : OFSP, assurance maladie des frontaliers ; CLEISS, droit d’option ; État de Genève.</>,
  },
  {
    q: "Que se passe-t-il si je ne choisis pas ?",
    a: ["Si vous êtes titulaire du droit d’option (ressortissant suisse ou de l’UE), vous êtes affilié d’office à la LAMal. Un choix tacite n’est pas valable. En cas de retard sans excuse valable, un supplément de prime peut s’appliquer."],
    src: <>Source : OFSP.</>,
  },
  {
    q: "Comment l’Urssaf calcule-t-elle la cotisation ?",
    a: ["Le simulateur applique le taux Urssaf 2026 de 8 % à vos revenus de l’avant-dernière année, après un abattement de 25 % du plafond annuel de la sécurité sociale (12 225 € en 2027) : pour 60 000 € de revenus 2025, (60 000 − 12 225) × 8 % = 3 822 € en 2027. Les revenus du patrimoine (loyers nets, intérêts, dividendes, plus-values) comptent aussi. Chaque frontalier du foyer déclare et paie sa propre cotisation ; les personnes à charge sont rattachées sans cotisation.", ...(COURTE ? [`${COURTE} Plafond 2027 : arrêté du 18 novembre 2026.`] : [])],
    src: <>Source : Urssaf, « Travail en Suisse : déclarer vos revenus ».</>,
  },
  {
    q: "Puis-je changer d’option plus tard ?",
    a: ["En principe non. Un nouveau contrat sans interruption, un changement de canton, un mariage ou une naissance ne rouvrent pas le choix."],
    src: <>Sources : OVAM (Vaud), CLEISS.</>,
  },
];

const LD = graph(
  {
    "@type": "WebPage",
    "@id": `${URL_}#webpage`,
    url: URL_,
    name: TITRE,
    description: DESCRIPTION,
    inLanguage: "fr-CH",
    isPartOf: { "@id": WEBSITE_ID },
    publisher: { "@id": ORG_ID },
    datePublished: "2026-11-22",
    dateModified: DATE_PAGE.simulateur,
    breadcrumb: { "@id": `${URL_}#breadcrumb` },
    mainEntity: { "@id": `${URL_}#outil` },
    citation: citationsFrontalier("fr"),
  },
  {
    "@type": "WebApplication",
    "@id": `${URL_}#outil`,
    name: "Simulateur frontalier : LAMal ou assurance maladie française",
    applicationCategory: "FinanceApplication",
    operatingSystem: "Web",
    inLanguage: "fr-CH",
    isAccessibleForFree: true,
    provider: { "@id": ORG_ID },
  },
  breadcrumbLd(MIETTES, `${URL_}#breadcrumb`),
  { ...faqLd(faqOutilLd(FAQ)), "@id": `${URL_}#faq` },
);

export default function Page() {
  return (
    <div className="page-outil">
      <JsonLd data={LD} />
      <SiteHeader current="frontaliers" altPath="/en/cross-border-calculator/" />
      <main id="contenu">
        <div className="wrap">
          <Breadcrumbs items={MIETTES} />
          <h1>Frontalier : LAMal ou assurance maladie française ?</h1>
          <p className="intro">Comparez les primes LAMal et la cotisation Urssaf de votre foyer pour 2027 avec les chiffres officiels de l’Urssaf et de l’OFSP. Vous vivez en France et travaillez en Suisse ? Préparez vos revenus 2025 en euros et les années de naissance de votre famille.</p>
          {COURTE ? <p className="note-outil reserve-provisoire">{COURTE}</p> : null}
          <SimulateurFrontalier reserve={RESERVE} />
          <p className="note-outil"><a href="#exemples">Voir cinq exemples sans saisie</a> · <Link prefetch={false} href="/frontaliers/">Droit d’option et démarches</Link></p>
          <p className="note-outil">Le choix est en principe définitif pour les ressortissants suisses ou de l’UE. Des règles particulières s’appliquent aux autres nationalités, dont celles de l’AELE et du Royaume-Uni.</p>
          <details className="confidentialite-outil">
            <summary>Calcul dans votre navigateur · Quelles données sont transmises ?</summary>
            <p className="prive">{PHRASE_PRIVEE_FRONTALIER.fr}</p>
          </details>
          <BandeConfiance signaux={["ofsp", "gratuit"]} compacte />
          <PartagerOutil path={PATH} title="Frontalier : LAMal ou assurance française ?" text={`Comparer la LAMal et l’assurance maladie française pour un foyer frontalier avec ${SOURCES}`} />
          <section className="mt-10 space-y-4" id="exemples">
            <h2>Comment le coût varie-t-il selon la situation du foyer ?</h2>
            <Exemples l="fr" bref />
            <a href={chemins.fr + "#frontaliers"}>Télécharger les exemples et consulter les sources</a>
          </section>
          <FrontalierOption locale="fr" />
        </div>

        <div className="wrap faq">
          <FaqSections faq={FAQ} />
          <p className="maj">Mis à jour le {dateLongue(DATE_PAGE.simulateur, "fr")}. Données : OFSP 2027, règle Urssaf 2026 et plafond 2027.</p>
        </div>
      </main>
      <SiteFooter note="Estimation donnée à titre d’information. Le montant appelé par l’Urssaf et la prime de votre assureur font foi." altPath="/en/cross-border-calculator/" />
    </div>
  );
}
