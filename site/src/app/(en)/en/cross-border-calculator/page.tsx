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
import { FrontalierOption } from "@/components/outils/frontalier-option";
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
const PATH = OUTILS_EN.simulateur;
const URL_ = abs(PATH);
const TITRE = "LAMal or French health insurance? Cross-border calculator";
const SOURCES = "official Urssaf and FOPH figures. The French rate and allowance for 2027 are still provisional.";
const DESCRIPTION =
  `Calculate your household’s Urssaf contribution and 2027 LAMal premiums in your browser using ${SOURCES}`;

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
    a: ["Urssaf charges 8% of your income from the year before last, after an allowance of 25% of the annual social security ceiling (€12,225 in 2027). For example, for €60,000 of 2025 income, (60,000 − 12,225) × 8% = €3,822 in 2027. Capital income (net rents, interest, dividends, capital gains) counts too. Each cross-border worker in the household declares and pays their own contribution; dependants are attached with no contribution.", "For 2027, the 8% rate and the allowance are still provisional: on 23 November 2026, when we last checked, the French social security financing act for 2027 had not been enacted and the order setting the 2027 annual social security ceiling (€48,900) had not yet been published."],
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
    citation: [
      "https://www.urssaf.fr/accueil/particulier/travailleur-frontalier-suisse/travail-suisse-declarer-revenus.html",
      "https://www.bag.admin.ch/fr/assurance-maladie-travailleurs-frontaliers-en-suisse",
      "https://www.cleiss.fr/faq/droit_d_option_des_frontaliers_france-suisse.html",
      "https://www.fedlex.admin.ch/eli/cc/1995/3867_3867_3867/fr#art_101a",
      "https://opendata.swiss/fr/dataset/health-insurance-premiums",
    ],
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
          <p className="intro">
            If you live in France and work in Geneva or in the canton of Vaud, describe your household person by person: the calculator shows side by side what it would pay in 2027 under LAMal and under French health insurance, using the official figures from Urssaf and the FOPH (OFSP, Federal Office of Public Health). In principle, the choice is final.
          </p>
          <p className="prive">
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M5 9V6a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" strokeWidth="1.8" />
              <rect x="3" y="9" width="14" height="10" rx="1.5" fill="currentColor" />
            </svg>
            {PHRASE_PRIVEE_FRONTALIER.en}
          </p>
          <BandeConfiance locale="en" signaux={["ofsp", "gratuit"]} compacte />
          <PartagerOutil
            locale="en"
            path={PATH}
            title="Cross-border worker: LAMal or French insurance?"
            text={`Compare Swiss LAMal and French health insurance for a cross-border household using ${SOURCES}`}
          />
          {RESERVE ? <p className="note-outil reserve-provisoire">{RESERVE}</p> : null}
          <SimulateurFrontalier locale="en" />
          <FrontalierOption locale="en" />
        </div>

        <div className="wrap faq">
          <FaqSections faq={FAQ} />
          <p className="maj">Updated on {dateLongue(DATE_PAGE.simulateur, "en")}. Data: FOPH 2027, Urssaf 2026 and 2027.</p>
        </div>
      </main>
      <SiteFooter locale="en" altPath={OUTILS.simulateur} note="Estimate for information only. The amount Urssaf asks for and your insurer’s premium prevail." />
    </div>
  );
}
