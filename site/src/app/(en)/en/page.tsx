import Link from "next/link";
import { DATE_PRIMES } from "@/lib/date-primes";
import { sourceExempleFoyer } from "@/lib/frontalier-reserve";
import { ANNEE_FISCALE, PLAFONDS, type AnneePlafond } from "@/lib/engines/impot3a";
import { nombre } from "@/lib/nombres";
import { CANTONS, calcule } from "@/lib/engines/subsides";
import { CONFIANCE } from "@/lib/confiance";
import { LU_LE } from "@/lib/garanties-pj";
import { PHRASE_PRIVEE_OUTILS } from "@/lib/champs-transmis";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { JsonLd } from "@/components/site/json-ld";
import { PaysageAccueil } from "@/components/site/paysage-accueil";
import { AccueilFeuille, AccueilSituations } from "@/components/site/accueil-feuille";
import { calculerSaison } from "@/components/site/saison";
import { aujourdhuiZurich, prochaineDate } from "@/lib/engines/delais";
import { textesDelais } from "@/lib/delais-textes";
import { pageMetadata } from "@/lib/metadata";
import { jsonLdAccueil } from "@/lib/jsonld-accueil";
import { ORG_ID, WEBSITE_ID, faqLd } from "@/lib/jsonld";
import { SuitePrimes } from "@/components/site/suite-primes";
import { BandeConfiance } from "@/components/site/bande-confiance";
import { FaqAccueil } from "@/components/site/faq-accueil";
import type { QuestionFaq } from "@/components/site/guide-page";
import { abs } from "@/lib/site";
import { DATE_PAGE } from "@/lib/donnees";
import { COMPTES_3A, RELEVE_LE, TAUX_MAX, TAUX_MIN, dateCh, reprises3a, tauxEn } from "@/lib/taux3a";
import { OUTILS_EN } from "@/lib/nav";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/* English home: the French home (src/app/(fr)/page.tsx) in English, same figures, links to the English pages. */
const TITRE = "Swiss health premiums 2027, cross-border workers and pillar 3a";
const DESCRIPTION =
  "2027 health insurance premiums from the insurers active in your part of French-speaking Switzerland (FOPH data). No sign-up or ads; runs in your browser.";

export const metadata: Metadata = pageMetadata({ title: TITRE, description: DESCRIPTION, path: "/en/", locale: "en", frPath: "/" });

/* Frequently asked questions (shown at the bottom of the page and repeated word for word in the FAQPage node). */
const FAQ: QuestionFaq[] = [
  {
    q: "Are Guide Assurance’s tools free?",
    a: `Yes, and they work with no sign-up and no ads. ${PHRASE_PRIVEE_OUTILS.en}`,
  },
  {
    q: "Where do the 2027 premiums in the comparison tool come from?",
    a: "They come from the Federal Office of Public Health (FOPH), which approves insurers’ premiums every year. The comparison tool shows them offer by offer, as published on priminfo.admin.ch, and the cantonal averages on this page are the ones the FOPH published on 29 September 2026.",
  },
  {
    q: "Do insurers pay to appear in the lists?",
    a: "No, no place in the lists is paid for. The comparison tool sorts offers from the lowest premium to the highest, and Guide Assurance does not recommend any policy.",
  },
  {
    q: "What happens when I ask for a call-back?",
    a: "Free call backs are available to Swiss residents only. Your request goes to a single partner insurance broker in French-speaking Switzerland, with your express consent. One of its advisers calls you at the time you chose, if you gave one, to go over your situation. Nothing binds you until you have signed.",
  },
  {
    q: "Which cantons does the site cover?",
    a: "It covers French-speaking Switzerland: Geneva, Vaud, Valais, Fribourg, Neuchâtel, Jura and the Bernese Jura. The comparison tool gives the premiums for each of their premium regions, and the guides point out cantonal rules where they depart from federal law.",
  },
];

const LD = {
  "@context": "https://schema.org",
  "@graph": [
    ...jsonLdAccueil["@graph"].slice(0, 3),
    {
      "@type": "WebPage",
      "@id": abs("/en/#webpage"),
      url: abs("/en/"),
      name: TITRE,
      description: DESCRIPTION,
      inLanguage: "en",
      isPartOf: { "@id": WEBSITE_ID },
      about: { "@id": ORG_ID },
      publisher: { "@id": ORG_ID },
      mainEntity: { "@id": abs(`${OUTILS_EN.comparateur}#outil`) },
      dateModified: DATE_PAGE.accueil,
    },
    {
      "@type": "WebApplication",
      "@id": abs(`${OUTILS_EN.comparateur}#outil`),
      name: "Compare 2027 LAMal premiums",
      url: abs(OUTILS_EN.comparateur),
      applicationCategory: "FinanceApplication",
      operatingSystem: "Web",
      inLanguage: "en",
      isAccessibleForFree: true,
      provider: { "@id": ORG_ID },
    },
    { ...faqLd(FAQ), "@id": abs("/en/#faq") },
  ],
};

/* Average adult premiums (FOPH, premiums published on 29.09.2026) and standard premium with CHF 300 deductible (Guide Assurance calculation). */
const PRIMES = [
  { canton: "Geneva", moy: "610.60", hausse: "+4.3%", avant: "585.40", g26: 78.6, w: 13.6, std: "771.00", min: "711.20", max: "915.70" },
  { canton: "Neuchâtel", moy: "558.80", hausse: "+5.3%", avant: "530.80", g26: 49.1, w: 15.1, std: "730.20", min: "675.60", max: "835.00" },
  { canton: "Jura", moy: "551.00", hausse: "+5.9%", avant: "520.50", g26: 43.5, w: 16.5, std: "703.50", min: "655.80", max: "810.60" },
  { canton: "Vaud", moy: "543.50", hausse: "+3.2%", avant: "526.60", g26: 46.8, w: 9.1, std: "693.50", min: "614.40", max: "780.80" },
  { canton: "Fribourg", moy: "465.50", hausse: "+5.2%", avant: "442.60", g26: 1.4, w: 12.4, std: "610.60", min: "551.00", max: "699.70" },
  { canton: "Valais", moy: "460.90", hausse: "+5.7%", avant: "436.10", g26: -2.1, w: 13.4, std: "584.60", min: "494.50", max: "652.90" },
];

/* Published guides (content/en): the full list is on /en/guides/. */
const GUIDES = [
  { titre: "Health insurance (LAMal) 2027: deductibles, models, changing insurer", href: "/en/health-insurance/", pour: "Households", lecture: "5 min" },
  { titre: "2027 LAMal premiums in French-speaking Switzerland, canton by canton", href: "/en/health-insurance/premiums/", pour: "Households", lecture: "4 min" },
  { titre: "Cross-border workers: LAMal or French insurance, the right of option", href: "/en/cross-border-workers/", pour: "Cross-border workers", lecture: "4 min" },
  { titre: "Moving to Switzerland: insurance for your first months", href: "/en/moving-to-switzerland/", pour: "New arrivals", lecture: "4 min" },
  { titre: "Pillar 3 in 2027: limits, deductions and death cover", href: "/en/pillar-3a/", pour: "Pensions", lecture: "4 min" },
  { titre: "Occupational pensions (LPP) for small businesses: 2027 thresholds and choosing a pension fund", href: "/en/business/occupational-pensions/", pour: "Business", lecture: "3 min" },
];

/* Tools, in home-page order. The first figure of each row comes from the tool itself (profile stated). */
type OutilLigne = { href: string; chiffre: string; legende: string; exemple?: string; titre: string; texte: string; cta: string };
const OUTILS_LISTE: OutilLigne[] = [
  {
    href: OUTILS_EN.comparateur,
    chiffre: "611.70 to 915.70",
    legende: `CHF a month · 106 offers for an adult in Geneva, CHF 300 deductible, with accident cover, all models, 2027 premiums · FOPH, checked on ${dateCh(DATE_PRIMES)}`,
    titre: "Compare 2027 LAMal premiums",
    texte: "The law sets the basic benefits, which are identical from one insurer to the next. The list shows the offers in your region sorted by premium, for your age, deductible and model.",
    cta: "See the premiums",
  },
  {
    href: OUTILS_EN.subsides,
    chiffre: `${CANTONS.filter(calcule).length} cantons`,
    legende: "Estimated monthly premium after the cantonal subsidy",
    titre: "Estimate my subsidy and net premium",
    texte: "Enter your income and the premium you found. The 2027 estimate covers Geneva, Vaud, Fribourg, Neuchâtel and Jura. For Valais, see the cantonal information.",
    cta: "Estimate my subsidy",
  },
  {
    href: OUTILS_EN.simulateur,
    chiffre: "6,452 to 26,857",
    legende: "CHF per year · 2027 LAMal for four people living in France",
    exemple: `Employed cross-border worker without accident cover, spouse not working, children aged 9 and 12 · ${sourceExempleFoyer("en")}`,
    titre: "Cross-border worker: LAMal or French insurance?",
    texte: "Depending on the insurer, this household would pay between these two amounts a year. The calculator sets the premiums against the Urssaf contribution due on your income.",
    cta: "Calculate for my household",
  },
  {
    href: OUTILS_EN.lettre,
    chiffre: "30 November",
    legende: "date of receipt to change insurer on 1 January",
    titre: "Cancellation letter",
    texte: "The tool works out the deadline from the law and your contract, then prepares a letter to print or copy.",
    cta: "Prepare my letter",
  },
];
/* TODO(3a): pillar 3a tools in progress. Add rows here (same shape as OUTILS_LISTE) once Sam gives the published
   addresses. Nothing renders while the list is empty: no link to a missing page. */
const PLAFOND_CALCUL = PLAFONDS[String(ANNEE_FISCALE) as AnneePlafond];
const OUTILS_3A: OutilLigne[] = [
  {
    href: "/en/pillar-3a/interest-rates/",
    chiffre: `${TAUX_MIN.toFixed(2)} to ${tauxEn(TAUX_MAX)}`,
    legende: `pillar 3a account rates at ${COMPTES_3A.length} banks, read on ${dateCh(RELEVE_LE)}`,
    titre: "Pillar 3a interest rates",
    texte: "We read each bank's rate on its own page, with its conditions. The list runs from the highest rate to the lowest, and no bank pays to be listed.",
    cta: "See the rates",
  },
  {
    href: "/en/pillar-3a/tax-savings/",
    /* Tax year of the calculator's scales: the ceiling shown is that year's. */
    chiffre: `CHF ${nombre(PLAFOND_CALCUL.avecLPP, 0, "en")}`,
    legende: `maximum deductible 3a payment for tax year ${ANNEE_FISCALE} with a pension fund (FSIO), worked out with the ${ANNEE_FISCALE} tax scales`,
    titre: "Pillar 3a tax savings in French-speaking Switzerland",
    texte: "The calculator estimates how much a 3a payment lowers your federal, cantonal and municipal tax, depending on your municipality, income and family.",
    cta: "Calculate",
  },
];

const Fleche = () => (
  <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
    <path d="M4 10h11M11 5l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" />
  </svg>
);

/* Deadlines on the build day (Zurich): a past deadline is said to be past, with the next possible change. */
const AUJOURDHUI = aujourdhuiZurich();
const DELAIS = textesDelais(AUJOURDHUI, "en").accueil;
const LCA = prochaineDate(AUJOURDHUI, 8, 30);

export default function Home() {
  return (
    <>
      <JsonLd data={LD} />
      <SiteHeader locale="en" altPath="/" />
      <main id="contenu" className="accueil">
        <AccueilFeuille locale="en" saisonInitiale={calculerSaison(AUJOURDHUI)} cartes={<PaysageAccueil />} />
        <AccueilSituations saisonInitiale={calculerSaison(AUJOURDHUI)} locale="en" />
        <BandeConfiance locale="en" />

        <section className="passage" id="passage" aria-labelledby="passage-titre">
          <div className="wrap">
            <h2 className="titre" id="passage-titre">{DELAIS.titre}</h2>
            <div className="echeances">
              <Alert variant="attention" className="echeance">
                <div className="date">{DELAIS.echeance.date}<span className="an">{DELAIS.echeance.an}</span></div>
                <div className="quoi">{DELAIS.echeance.quoi}</div>
              </Alert>
              <Alert variant="attention" className="echeance">
                <div className="date">30.09<span className="an">.{LCA.getFullYear()}</span></div>
                <div className="quoi">Supplementary insurance (LCA): common deadline, check it in your contract</div>
              </Alert>
            </div>
            <div className="grille">
              <div>
                {DELAIS.points.length ? (
                  <ul className="delais-points">
                    {DELAIS.points.map((p) => (
                      <li key={p.quand}><b>{p.quand}</b>{p.texte}</li>
                    ))}
                  </ul>
                ) : <p className="texte">{DELAIS.texte}</p>}
                <p className="texte">
                  For basic insurance, the new insurer must accept you, whatever your health.
                </p>
                <p className="texte">
                  Supplementary insurance (LCA, Insurance Contract Act) works differently. Because the new insurer can refuse you on health grounds, it is safer to wait for its written acceptance before you cancel. The law lets you cancel for the end of the third year of the contract, then of each year, with three months’ notice (art. 35a LCA).
                </p>
                <p className="texte">
                  Our <a href={OUTILS_EN.lettre}>cancellation letter tool</a> works out the deadline for your contract, and your data stays on your device.
                </p>
              </div>
              <figure className="extrait document">
                <p className="source"><strong>Sample cancellation clause for supplementary insurance (LCA)</strong><br />Based on common wording, without copying a specific contract.</p>
                <p className="clause">
                  <b>Cancellation.</b> The policyholder may cancel the contract for the end of a calendar year, <mark>subject to three months’ notice</mark>. Any new insurance application may be subject to a health assessment.
                </p>
                <figcaption className="note">
                  <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
                    <circle className="i-fond" cx="12" cy="12" r="10.5" strokeWidth="1.8" />
                    <path className="i-trait" d="M12 10.5v6" strokeWidth="2.2" strokeLinecap="round" />
                    <circle className="i-point" cx="12" cy="7.3" r="1.4" />
                  </svg>
                  <span>
                    <b>What it means</b>In this example, your letter must arrive by 30 September. Since the new insurer can refuse you on health grounds, it is safer to wait for its written confirmation before sending it.
                  </span>
                </figcaption>
              </figure>
            </div>
          </div>
        </section>

        <section className="outils" id="outils" aria-labelledby="outils-titre">
          <div className="wrap">
            <h2 className="titre" id="outils-titre">Which tools should you use before changing insurance?</h2>
            <p className="texte">The tools below are free and need no sign-up. {PHRASE_PRIVEE_OUTILS.en}</p>
            <ul className="outils-liste" role="list">
              {[...OUTILS_LISTE, ...OUTILS_3A].map((o) => (
                <li key={o.href}>
                  <a className="outil-ligne" href={o.href}>
                    <span className="outil-chiffre">
                      {o.chiffre}
                      <small>{o.legende}</small>
                    </span>
                    <span className="outil-texte">
                      <b>{o.titre}</b>
                    </span>
                    <span className="outil-cta">
                      {o.cta}
                      <Fleche />
                    </span>
                  </a>
                  <details className="outil-detail">
                    <summary>{o.exemple ? "Profile and source" : "How it works"}<span className="sr"> — {o.titre}</span></summary>
                    {o.exemple && <p>{o.exemple}</p>}
                    <p>{o.texte}</p>
                  </details>
                </li>
              ))}
              <li className="bientot-ligne">
                <b>Which deductible should you choose?</b> A tool in preparation will show the level of costs above which the low deductible pays off.
              </li>
            </ul>
            <p className="texte reperes">
              For this year’s figures, see the <Link href="/en/key-figures-2027/">key figures for 2027</Link>, the <Link href="/en/health-insurance/premium-barometer/">premium barometer</Link> by canton and <Link href="/en/health-insurance/premiums/regions/">premiums by region</Link>.
            </p>
            <p className="texte reperes">
              For pillar 3a, the <Link href="/en/pillar-3a/interest-rates/history/">3a rate history</Link> follows every Monday survey and the <Link href="/en/pillar-3a/tax-savings/municipalities/">tax saving by municipality</Link> compares every municipality in French-speaking Switzerland, and <Link href="/en/vested-benefits/interest-rates/">vested benefits rates</Link> are read the same way as 3a rates.{reprises3a("en") ? ` 3a rate survey of ${dateCh(RELEVE_LE)}${reprises3a("en")}.` : null}
            </p>
            <p className="texte reperes">
              The <Link href="/en/news/">news</Link> reports new official figures with their sources, and <Link href="/en/renewal-reminders/">renewal reminders</Link> put the deadlines in your calendar.
            </p>
          </div>
        </section>

        <section className="primes" id="primes" aria-labelledby="primes-titre">
          <div className="wrap">
            <h2 className="titre" id="primes-titre">How much does basic health insurance cost in 2027 in French-speaking Switzerland?</h2>
            <p className="texte">
              In 2027, the average adult premium across all deductibles and models ranges from CHF 460.90 per month in Valais to CHF 610.60 in Geneva. The Swiss average is CHF 487.60, up 4.9% (FOPH, Federal Office of Public Health, premiums published on 29.09.2026).
            </p>
            <p className="texte">
              According to Guide Assurance calculations on the FOPH tables, the standard premium for an adult varies by 24 to 32% between the lowest and the highest premium in the same canton (CHF 300 deductible, with accident cover, all premium regions of the canton). The choice of insurer matters almost as much as the canton.
            </p>
            <div className="grille">
              <div>
                <figure className="graphe" style={{ "--ch": "25.7%" } as React.CSSProperties}>
                  <ul className="g-liste">
                    {PRIMES.map((p) => (
                      <li className="g-row" key={p.canton}>
                        <span className="g-nom">{p.canton}</span>
                        <span className="g-piste" aria-hidden="true">
                          <i className="g-seg" style={{ left: `${p.g26}%`, width: `${p.w}%` }} />
                          <i className="g-26" style={{ left: `${p.g26}%` }} />
                          <i className="g-27" style={{ left: `${(p.g26 + p.w).toFixed(1)}%` }} />
                        </span>
                        <span className="g-val">
                          {p.moy} <em>{p.hausse}</em>
                          <span className="sr"> (2026: {p.avant})</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                  <figcaption className="g-leg">
                    <span className="g-k" />
                    2026 <span className="g-k g-k27" />
                    2027 <span className="g-kch" />
                    Swiss average 2027 (487.60). Average adult premium, CHF per month.
                  </figcaption>
                </figure>
              <p className="primes-lien">
                <a className={buttonVariants({ variant: "outline" })} href={OUTILS_EN.comparateur}>
                  See the premiums for your municipality
                  <Fleche />
                </a>
              </p>
              </div>
              <Table variant="chiffres">
                <TableCaption>Monthly basic health insurance premiums, adult, in CHF (FOPH, 2027 premiums)</TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Canton</TableHead>
                    <TableHead scope="col">Average 2027</TableHead>
                    <TableHead scope="col">Increase</TableHead>
                    <TableHead scope="col">Standard, CHF 300 deductible</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {PRIMES.map((p) => (
                    <TableRow key={p.canton}>
                      <TableHead scope="row">{p.canton}</TableHead>
                      <TableCell>{p.moy}</TableCell>
                      <TableCell>{p.hausse}</TableCell>
                      <TableCell>
                        {p.std}
                        <span className="fourchette">
                          {p.min} to {p.max}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="note-donnees">
              The average includes all deductibles and all models, which is why it is lower; it is an FOPH estimate. The “Standard” column gives the median of the insurers in the canton (standard model, with accident cover), then the lowest and the highest; Guide Assurance calculated it from the FOPH premium tables of 22.10.2026, rounded to 10 centimes. The comparison tool uses individual offers from priminfo.admin.ch, retrieved on {dateCh(DATE_PRIMES)}.
            </p>
            <SuitePrimes locale="en" emplacement="accueil" />
          </div>
        </section>

        <section className="itineraires" id="itineraires" aria-labelledby="itin-titre">
          <div className="wrap">
            <h2 className="titre" id="itin-titre">Where can you find the rules for your situation?</h2>
            <p className="texte">The guides below set them out situation by situation. Each one shows its update date and sources, and we review it when premiums or the law change.</p>
            <table>
              <thead>
                <tr>
                  <th scope="col">Guide</th>
                  <th scope="col">For</th>
                  <th scope="col" className="num">Reading</th>
                </tr>
              </thead>
              <tbody>
                {GUIDES.map((g) => (
                  <tr key={g.href}>
                    <td>
                      <a href={g.href}>{g.titre}</a>
                    </td>
                    <td className="pour">{g.pour}</td>
                    <td className="num">{g.lecture}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="texte reperes">
              <a href={OUTILS_EN.garantiesPj}>{CONFIANCE.contratsPj} legal protection policies compared</a>: terms and conditions read on {dateCh(LU_LE)}.
            </p>
          </div>
        </section>

        <FaqAccueil titre="Frequently asked questions" faq={FAQ} />
      </main>
      <SiteFooter locale="en" altPath="/" note="Premiums: FOPH." />
    </>
  );
}
