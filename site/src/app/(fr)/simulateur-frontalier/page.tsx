import { PHRASE_PRIVEE_FRONTALIER } from "@/lib/champs-transmis";
import { reserveProvisoire } from "@/lib/frontalier-reserve";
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
const PATH = OUTILS.simulateur;
const URL_ = abs(PATH);
const TITRE = "Frontalier : LAMal ou assurance française ? Simulateur 2027";
const SOURCES = "les chiffres officiels de l’Urssaf et de l’OFSP. Le taux et l’abattement français pour 2027 restent provisoires.";
const DESCRIPTION =
  "LAMal et cotisation 2027 dans votre navigateur, selon les chiffres officiels de l’Urssaf et de l’OFSP. Taux et abattement français provisoires.";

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
    a: ["L’Urssaf prélève 8 % de vos revenus de l’avant-dernière année, après un abattement de 25 % du plafond annuel de la sécurité sociale (12 225 € en 2027). Par exemple, pour 60 000 € de revenus 2025, (60 000 − 12 225) × 8 % = 3 822 € en 2027. Les revenus du patrimoine (loyers nets, intérêts, dividendes, plus-values) comptent aussi. Chaque frontalier du foyer déclare et paie sa propre cotisation ; les personnes à charge sont rattachées sans cotisation.", "Pour 2027, le taux de 8 % et l’abattement restent provisoires : au 23 novembre 2026, date de notre dernière vérification, la loi de financement de la sécurité sociale pour 2027 n’était pas promulguée et l’arrêté fixant le plafond annuel de la sécurité sociale 2027 (48 900 €) n’était pas encore paru."],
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
          <p className="intro">Vous vivez en France et travaillez à Genève ou dans le canton de Vaud ? Comparez les coûts de votre foyer en 2027 selon les chiffres officiels de l’Urssaf et de l’OFSP. Le choix est en principe définitif.</p>
          <details className="confidentialite-outil">
            <summary>Calcul dans votre navigateur · Quelles données sont transmises ?</summary>
            <p className="prive">{PHRASE_PRIVEE_FRONTALIER.fr}</p>
          </details>
          {RESERVE ? <p className="note-outil reserve-provisoire">{RESERVE}</p> : null}
          <SimulateurFrontalier />
          <BandeConfiance signaux={["ofsp", "gratuit"]} compacte />
          <PartagerOutil path={PATH} title="Frontalier : LAMal ou assurance française ?" text={`Comparer la LAMal et l’assurance maladie française pour un foyer frontalier avec ${SOURCES}`} />
          <FrontalierOption locale="fr" />
        </div>

        <div className="wrap faq">
          <FaqSections faq={FAQ} />
          <p className="maj">Mis à jour le {dateLongue(DATE_PAGE.simulateur, "fr")}. Données : OFSP 2027, Urssaf 2026 et 2027.</p>
        </div>
      </main>
      <SiteFooter note="Estimation donnée à titre d’information. Le montant appelé par l’Urssaf et la prime de votre assureur font foi." altPath="/en/cross-border-calculator/" />
    </div>
  );
}
