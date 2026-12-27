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
import { OUTILS, OUTILS_EN } from "@/lib/nav";

/* English version of /simulateur-frontalier/: same engine, English interface. */
/* Chiffres français provisoires : dits à côté du simulateur, pas seulement dans la FAQ. */
const RESERVE = reserveProvisoire(2027, "en");
const COURTE = reserveCourte(2027, "en");
const PATH = OUTILS_EN.simulateur;
const URL_ = abs(PATH);
const TITRE = "LAMal or French health insurance? Cross-border calculator";
const SOURCES = "official Urssaf and FOPH figures. The French rate and allowance for 2027 are still provisional.";
const DESCRIPTION =
  "Compare 2027 household costs using official Urssaf and FOPH figures. Five examples. The French rate and deduction are provisional.";

export const metadata: Metadata = pageMetadata({ title: TITRE, description: DESCRIPTION, path: PATH, locale: "en", frPath: OUTILS.simulateur });

const MIETTES: Miette[] = [
  { name: "Home", href: "/en/" },
  { name: "Cross-border workers", href: "/en/cross-border-workers/" },
  { name: "LAMal or French insurance" },
];

/* Questions affichées sous l'outil, reprises telles quelles dans le JSON-LD (FAQPage). */
const FAQ: FaqOutil[] = [
  {
    q: "How long do I have to choose between LAMal and French insurance?",
    a: ["Swiss and EU nationals have three months from the start of their work in Switzerland (or from their move to France). Other nationalities, including EFTA and the UK, follow specific rules (FOPH). Once your CPAM (French local health insurance fund) has stamped the “Choix du système” (choice of system) form, you send it yourself to the Geneva health insurance service or to the OVAM (Vaud), because the CPAM does not forward it."],
    src: <>Sources: FOPH, health insurance for cross-border workers; CLEISS, right of option; State of Geneva.</>,
  },
  {
    q: "What happens if I do not choose?",
    a: ["If you are entitled to the option (Swiss or EU national), you are automatically enrolled in LAMal. A tacit choice is not valid. If you are late without a valid excuse, a premium surcharge can apply."],
    src: <>Source: FOPH.</>,
  },
  {
    q: "How does Urssaf calculate the contribution?",
    a: ["The calculator applies the 2026 Urssaf rate of 8% to your income from the year before last, after an allowance of 25% of the annual social security ceiling (€12,225 in 2027): for €60,000 of 2025 income, (60,000 − 12,225) × 8% = €3,822 in 2027. Capital income (net rents, interest, dividends, capital gains) counts too. Each cross-border worker in the household declares and pays their own contribution; dependants are attached with no contribution.", ...(COURTE ? [`${COURTE} 2027 ceiling: order of 18 November 2026.`] : [])],
    src: <>Source: Urssaf, “Travail en Suisse : déclarer vos revenus” (Working in Switzerland: declaring your income).</>,
  },
  {
    q: "Can I change option later?",
    a: ["In principle, no. A new contract with no break, a change of canton, a marriage or a birth does not reopen the choice."],
    src: <>Sources: OVAM (Vaud), CLEISS.</>,
  },
];

const LD = graph(
  {
    "@type": "WebPage",
    "@id": `${URL_}#webpage`,
    url: URL_,
    name: TITRE,
    description: DESCRIPTION,
    inLanguage: "en",
    isPartOf: { "@id": WEBSITE_ID },
    publisher: { "@id": ORG_ID },
    datePublished: "2026-11-22",
    dateModified: DATE_PAGE.simulateur,
    breadcrumb: { "@id": `${URL_}#breadcrumb` },
    mainEntity: { "@id": `${URL_}#outil` },
    citation: citationsFrontalier("en"),
  },
  {
    "@type": "WebApplication",
    "@id": `${URL_}#outil`,
    name: "Cross-border calculator: Swiss LAMal or French health insurance",
    applicationCategory: "FinanceApplication",
    operatingSystem: "Web",
    inLanguage: "en",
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
      <SiteHeader current="frontaliers" locale="en" altPath={OUTILS.simulateur} />
      <main id="contenu">
        <div className="wrap">
          <Breadcrumbs items={MIETTES} locale="en" />
          <h1>Cross-border worker: LAMal or French health insurance?</h1>
          <p className="intro">Compare your household’s Swiss premiums and estimated French contributions for 2027 using official figures from Urssaf and the FOPH. If you live in France and work in Switzerland, have your 2025 income in euros and your family’s birth years to hand.</p>
          {COURTE ? <p className="note-outil reserve-provisoire">{COURTE}</p> : null}
          <SimulateurFrontalier reserve={RESERVE} locale="en" />
          <p className="note-outil"><a href="#exemples">See five examples without entering data</a> · <Link prefetch={false} href="/en/cross-border-workers/">Eligibility and forms</Link></p>
          <p className="note-outil">The choice is generally final for Swiss and EU nationals. Special rules apply to other nationalities, including EFTA and UK nationals.</p>
          <details className="confidentialite-outil">
            <summary>Calculated in your browser · What data is shared?</summary>
            <p className="prive">{PHRASE_PRIVEE_FRONTALIER.en}</p>
          </details>
          <BandeConfiance locale="en" signaux={["ofsp", "gratuit"]} compacte />
          <PartagerOutil
            locale="en"
            path={PATH}
            title="Cross-border worker: LAMal or French insurance?"
            text={`Compare Swiss LAMal and French health insurance for a cross-border household using ${SOURCES}`}
          />
          <section className="mt-10 space-y-4" id="exemples">
            <h2>How does household composition affect the cost?</h2>
            <Exemples l="en" bref />
            <a href={chemins.en + "#frontaliers"}>Download the examples and check the sources</a>
          </section>
          <FrontalierOption locale="en" />
        </div>

        <div className="wrap faq">
          <FaqSections faq={FAQ} />
          <p className="maj">Updated on {dateLongue(DATE_PAGE.simulateur, "en")}. Data: FOPH 2027, 2026 Urssaf rule and 2027 ceiling.</p>
        </div>
      </main>
      <SiteFooter locale="en" altPath={OUTILS.simulateur} note="Estimate for information only. The amount Urssaf asks for and your insurer’s premium prevail." />
    </div>
  );
}
