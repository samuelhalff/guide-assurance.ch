import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { JsonLd } from "@/components/site/json-ld";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { references } from "@/lib/exports-observatoire";
import { publication, periodes, meta, annee, cas, cantons, chemins, change, dates, formats, ids, lien, lignes, maj, primes, sources, type Jeu } from "@/lib/observatoire";
import { ORG_ID, WEBSITE_ID, breadcrumbLd, graph } from "@/lib/jsonld";
import { abs } from "@/lib/site";
import { pageMetadata } from "@/lib/metadata";
import { dateLongue, type Locale } from "@/lib/i18n";
import { chf, nombre, pct } from "@/lib/nombres";
import { cheminBarometre } from "@/lib/pages-idees";
import { infoCanton } from "@/lib/barometre";
import { OUTILS, OUTILS_EN, PAGES_DONNEES, PAGES_DONNEES_EN } from "@/lib/nav";
import { reserveCourte, reserveProvisoire } from "@/lib/frontalier-reserve";

const titres = { fr: "Observatoire des primes maladie 2027", en: "Health insurance data for 2027" };
const descriptions = {
  fr: "Comparez cinq foyers types de frontaliers, les primes LAMal par pays et les moyennes cantonales. Sources, méthodes et téléchargements CSV et JSON.",
  en: "Compare five cross-border scenarios, Swiss premiums by country of residence and cantonal averages. Includes sources, methods and CSV and JSON downloads.",
};
const textes = {
  frontaliers: {
    fr: ["LAMal ou assurance française pour un frontalier ?", "Cinq simulations annuelles pour des salariés résidant en France. Les paramètres français 2027 sont provisoires. Les primes LAMal sont calculées par foyer."],
    en: ["Swiss or French health insurance for a cross-border worker?", "Five annual examples for employees living in France. French estimates use provisional 2027 parameters. Swiss premiums cover the household."],
  },
  "primes-ue": {
    fr: ["Primes LAMal par pays de résidence", "Primes mensuelles minimales, médianes et maximales par pays, classe d’âge et couverture accidents dans l’UE, l’AELE et au Royaume-Uni."],
    en: ["Swiss premiums by country of residence", "Minimum, median and maximum monthly premiums by country, age group and accident cover in the EU, EFTA and the UK."],
  },
  cantons: {
    fr: ["Primes des résidents en Suisse romande", "Moyennes mensuelles de l’OFSP pour les adultes résidant dans six cantons romands, avec leur variation par rapport à 2026."],
    en: ["Premiums for residents of western Switzerland", "FOPH average monthly premiums for adults resident in six Swiss cantons, with changes from 2026."],
  },
};

export function metaObservatoire(l: Locale) {
  return pageMetadata({ title: titres[l], description: descriptions[l], path: chemins[l], locale: l,
    frPath: chemins.fr, enPath: chemins.en });
}

/* bref : sur le simulateur, la réserve complète est déjà à côté du résultat. */
export function Exemples({ l, bref = false }: { l: Locale; bref?: boolean }) {
  const fr = l === "fr";
  const taux = nombre(change, 2, l);
  const reserve = (bref ? reserveCourte : reserveProvisoire)(annee, l);
  const seul = cas.find(c => c.profil === "seul")!;
  const famille = cas.find(c => c.profil === "famille")!;
  const difference = (c: typeof seul) => {
    const n = c.ecart_min_lamal_moins_urssaf_chf;
    if (!n) return fr ? "le même coût" : "the same cost";
    return chf(Math.abs(n), l) + (fr ? (n < 0 ? " de moins" : " de plus") : (n < 0 ? " less" : " more"));
  };
  const noms: Record<string, string[]> = {
    seul: ["Adulte seul", "Single adult"], couple: ["Conjoint sans activité", "Non-working spouse"],
    famille: ["Conjoint sans activité + 2 enfants", "Non-working spouse + 2 children"],
    deux_ch: ["Deux frontaliers", "Two cross-border workers"],
    mixte: ["Conjoint en France + 2 enfants", "Spouse working in France + 2 children"],
  };
  return <>
    <p>{fr
      ? "Le salarié frontalier de 40 ans déclare 60 000 € pour 2025. Son conjoint de 38 ans est sans activité, travaille en Suisse (40 000 € déclarés en plus, cotisation calculée séparément) ou en France. Les enfants ont 9 et 12 ans. Les salariés en Suisse sont couverts contre les accidents par leur employeur et ont suspendu cette couverture dans la LAMal. Les proches à charge la conservent."
      : "The 40-year-old worker declares €60,000 for 2025. Their 38-year-old spouse has no job, works in Switzerland (an additional €40,000 assessed separately) or works in France. Children are 9 and 12. Swiss employees have suspended accident cover under LAMal because their employers cover them. Dependants retain it."}</p>
    <p>{fr
      ? `Année complète, hors frais de soins. Taux illustratif de ${taux} CHF pour 1 €. Les deux frontaliers font par hypothèse le même choix. Pour chaque famille, on additionne les primes chez une même caisse avant de relever le milieu des ${cas[0].assureurs} tarifs.`
      : `Full year, excluding care costs, at an illustrative CHF ${taux} per euro. Both cross-border workers are assumed to choose the same system. The median is the middle of ${cas[0].assureurs} quotes after adding up premiums with the same insurer.`}</p>
    {reserve && <p className="note-outil reserve-provisoire">{reserve}</p>}
    <p className="note-outil"><strong>{fr ? "Ce que change la taille du foyer" : "How household size affects the result"}</strong><br />
      {fr
        ? `Par rapport à la cotisation française estimée, la prime LAMal la plus basse représente ${difference(seul)} par an pour l’adulte seul et ${difference(famille)} pour le couple avec deux enfants et un seul revenu. Dans cet exemple, chaque personne à charge ajoute une prime suisse. La cotisation française reste à ${chf(seul.urssaf_an_chf, l)} par an.`
        : `Compared with the estimated French contribution, the lowest LAMal premium costs ${difference(seul)} per year for a single adult and ${difference(famille)} for a single-income couple with two children. In this example each dependant adds a Swiss premium. The French contribution stays at ${chf(seul.urssaf_an_chf, l)} per year.`}
    </p>
    <Table variant="chiffres" scrollLabel={fr ? "Comparaison des coûts annuels par foyer" : "Annual household cost comparison"}>
      <TableCaption>{fr ? "Coût annuel 2027 en CHF, arrondi au franc." : "Annual 2027 costs in CHF, rounded to whole francs."}</TableCaption>
      <TableHeader><TableRow>
        {(fr ? ["Foyer", "Assurés LAMal", "Urssaf estimée", "LAMal min.", "Médiane", "Max."] :
          ["Household", "Covered by LAMal", "Urssaf estimate", "LAMal min.", "Median", "Max."]).map(x => <TableHead scope="col" key={x}>{x}</TableHead>)}
      </TableRow></TableHeader>
      <TableBody>{cas.map(r => <TableRow key={r.profil}>
        <TableHead scope="row">{noms[r.profil][fr ? 0 : 1]}</TableHead>
        {[r.assures_lamal, r.urssaf_an_chf, r.lamal_min_an_chf, r.lamal_mediane_an_chf, r.lamal_max_an_chf]
          .map((x,i) => <TableCell key={i}>{nombre(x, 0, l)}</TableCell>)}
      </TableRow>)}</TableBody>
    </Table>
    <p className="note-outil">{fr
      ? "Dans la dernière ligne, le conjoint qui travaille en France et les enfants relèvent du régime français dans cet exemple. Seul le frontalier entre dans la comparaison. Les montants excluent les coûts propres au conjoint en France."
      : "In the last example the spouse working in France and the children are covered in France. Only the cross-border worker is included in the comparison. The spouse’s own French costs are excluded."}</p>
  </>;
}

export function Observatoire({ l }: { l: Locale }) {
  const fr = l === "fr", autre = fr ? chemins.en : chemins.fr;
  const o = fr ? OUTILS : OUTILS_EN;
  const pages = fr ? PAGES_DONNEES : PAGES_DONNEES_EN;
  const autres = [
    [pages.regions, fr ? "Primes par région, dont le Jura bernois (couverture partielle)" : "Premiums by region, including the Bernese Jura (partial coverage)", "primes-2027-regions"],
    [pages.communes3a, fr ? "Économie d’impôt 3a par commune" : "Pillar 3a tax savings by municipality", "economie-impot-3a-communes-2026"],
    [pages.historique3a, fr ? "Taux 3a hebdomadaires, vérifiés ou repris" : "Weekly pillar 3a rates, checked or carried forward", "taux-3a-historique"],
    [pages.historique3a, fr ? "Archives des taux 3a" : "Historical pillar 3a rates", "taux-3a-archives"],
  ] as const;
  const url = abs(chemins[l]), catalogue = url + "#catalogue";
  const miettes = [{ name: fr ? "Accueil" : "Home", href: fr ? "/" : "/en/" }, { name: titres[l] }];
  const ld = graph(
    { "@type": "CollectionPage", "@id": url + "#webpage", name: titres[l], url, description: descriptions[l],
      inLanguage: fr ? "fr-CH" : "en", isPartOf: { "@id": WEBSITE_ID }, publisher: { "@id": ORG_ID },
      mainEntity: { "@id": catalogue }, dateModified: maj, breadcrumb: { "@id": url + "#breadcrumb" } },
    breadcrumbLd(miettes, url + "#breadcrumb"),
    { "@type": "DataCatalog", "@id": catalogue, name: titres[l], url, publisher: { "@id": ORG_ID },
      dataset: [...ids, ...autres.map(a => a[2])].map(id => ({ "@id": url + "#" + id })) },
    ...autres.map(([path, label, file]) => ({
      "@type": "Dataset", "@id": url + "#" + file, name: label, url: abs(path),
      description: label + (fr ? ". Données téléchargeables et méthode de calcul sur la page de référence." : ". Downloadable records and details on how the figures are compiled on the linked page."),
      datePublished: publication, dateModified: [publication, references[file].date_reference].sort().at(-1),
      isBasedOn: references[file].sources, temporalCoverage: references[file].periode, spatialCoverage: references[file].territoire,
      isAccessibleForFree: true, version: "1",
      creator: { "@id": ORG_ID }, publisher: { "@id": ORG_ID }, includedInDataCatalog: { "@id": catalogue },
      distribution: [
        { "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: abs("/data/" + file + ".csv") },
        { "@type": "DataDownload", encodingFormat: "application/json", contentUrl: abs("/data/observatoire/" + file + ".json") },
      ],
    })),
    ...ids.map(id => ({
      "@type": "Dataset", "@id": url + "#" + id, url: url + "#" + id, name: textes[id][l][0],
      description: textes[id][l][1], creator: { "@id": ORG_ID }, publisher: { "@id": ORG_ID },
      includedInDataCatalog: { "@id": catalogue }, temporalCoverage: periodes[id],
      spatialCoverage: meta[id].territoire, datePublished: publication, version: "1",
      isAccessibleForFree: true, isBasedOn: sources[id], dateModified: [publication, dates[id]].sort().at(-1),
      distribution: formats.map(f => ({ "@type": "DataDownload", encodingFormat: f === "csv" ? "text/csv" : "application/json", contentUrl: abs(lien(id, f)) })),
    })));
  const extrait = primes.filter(p => ["FR", "DE", "IT", "AT"].includes(p.pays) && p.classe === "adulte");
  function donnees(id: Jeu) {
    return <p className="mt-4">
      {fr ? "Données du " : "Data reference date "}{dateLongue(dates[id], l)} · {lignes[id].length} {fr ? "lignes" : "rows"} · {" "}
      {formats.map(f => <a key={f} className="mr-4" href={lien(id, f)} download aria-label={textes[id][l][0] + " " + f.toUpperCase()}>{f.toUpperCase()}</a>)}
    </p>;
  }
  return <div className="page-outil page-donnees">
    <JsonLd data={ld} /><SiteHeader locale={l} altPath={autre} rappel={false} />
    <main id="contenu"><div className="wrap">
      <Breadcrumbs items={miettes} locale={l} /><h1>{titres[l]}</h1>
      <p className="intro">{fr ? "Vous travaillez à Genève ou dans le canton de Vaud ? Si vous habitez en France, utilisez les primes France. Les moyennes cantonales concernent les personnes qui vivent en Suisse." : "Working in Geneva or Vaud but living in France? Use the rates for France. Cantonal averages cover Swiss residents."}</p>
      <nav aria-label={fr ? "Jeux de données" : "Datasets"}><ul>{ids.map(id => <li key={id}><a href={"#" + id}>{textes[id][l][0]}</a></li>)}
        <li><a href="#series">{fr ? "Régions et pilier 3a" : "Regions and pillar 3a"}</a></li>
      </ul></nav>
      <section id="frontaliers" className="mt-10 space-y-4">
        <h2>{textes.frontaliers[l][0]}</h2><p>{textes.frontaliers[l][1]}</p>
        <Exemples l={l} />
        <p><a href={o.simulateur}>{fr ? "Simuler mon foyer" : "Calculate for my household"}</a> · <a href={fr ? "/frontaliers/" : "/en/cross-border-workers/"}>{fr ? "Comprendre le droit d’option" : "How the right to choose works"}</a></p>
        <p><a href={sources.frontaliers[0]}>{fr ? "OFSP, primes UE" : "FOPH, EU premiums"}</a> · <a href={sources.frontaliers[1]}>{fr ? "Urssaf, revenus" : "Urssaf income guidance"}</a> · <a href={sources.frontaliers[2]}>{fr ? "Plafond français 2027" : "French ceiling for 2027"}</a></p>
        {donnees("frontaliers")}
      </section>
      <section id="primes-ue" className="mt-10 space-y-4">
        <h2>{textes["primes-ue"][l][0]}</h2><p>{textes["primes-ue"][l][1]}</p>
        <Table variant="chiffres" scrollLabel={fr ? "Primes mensuelles par pays" : "Monthly premiums by country"}>
          <TableCaption>{fr ? "Adultes dès 26 ans, CHF par mois en 2027, franchise de 300 CHF." : "Adults aged 26 and over, CHF per month in 2027, CHF 300 deductible."}</TableCaption>
          <TableHeader><TableRow>{(fr ? ["Pays", "Accidents", "Min.", "Médiane", "Max."] : ["Country", "Accident cover", "Min.", "Median", "Max."]).map(c => <TableHead scope="col" key={c}>{c}</TableHead>)}</TableRow></TableHeader>
          <TableBody>{extrait.map(r => <TableRow key={r.pays + r.accident}>
            <TableHead scope="row">{r.pays}</TableHead><TableCell>{r.accident ? (fr ? "Avec" : "Yes") : (fr ? "Sans" : "No")}</TableCell>
            {[r.min_mois_chf, r.mediane_mois_chf, r.max_mois_chf].map((x,i) => <TableCell key={i}>{nombre(x,2,l)}</TableCell>)}
          </TableRow>)}</TableBody>
        </Table>
        <p>{fr ? "La médiane donne le même poids à chaque assureur. Les fichiers couvrent aussi les jeunes de 19 à 25 ans et les enfants jusqu’à 18 ans, hors remises pour famille nombreuse." : "Each insurer has equal weight in the median. Files also cover young adults aged 19–25 and children up to 18, excluding large-family discounts."}</p>
        <p><a href={o.primesUe}>{fr ? "Comparer tous les pays" : "Compare all countries"}</a> · <a href={sources["primes-ue"][0]}>{fr ? "OFSP, Prämien_EU" : "FOPH, Prämien_EU"}</a></p>
        {donnees("primes-ue")}
      </section>
      <section id="cantons" className="mt-10 space-y-4">
        <h2>{textes.cantons[l][0]}</h2><p>{textes.cantons[l][1]}</p>
        <Table variant="chiffres">
          <TableCaption>{fr ? "Prime moyenne d’un adulte par mois. Chaque canton ouvre son baromètre." : "Average monthly adult premium. Select a canton for its premium barometer."}</TableCaption>
          <TableHeader><TableRow>{["Canton", "2026", "2027", fr ? "Variation" : "Change"].map(c => <TableHead scope="col" key={c}>{c}</TableHead>)}</TableRow></TableHeader>
          <TableBody>{cantons.map(c => <TableRow key={c.canton}>
            <TableHead scope="row"><a href={cheminBarometre(c.canton, l)}>{infoCanton(c.canton)[l]}</a></TableHead>
            <TableCell>{chf(c.adulte_precedent_mois_chf,l,2)}</TableCell><TableCell>{chf(c.adulte_moyenne_mois_chf,l,2)}</TableCell><TableCell>{pct(c.variation_pct,l,1)}</TableCell>
          </TableRow>)}</TableBody>
        </Table>
        <p><a href={sources.cantons[0]}>{fr ? "OFSP, moyennes par classe d’âge" : "FOPH averages by age group"}</a></p>
        {donnees("cantons")}
      </section>
      <section id="series" className="mt-10 space-y-4">
        <h2>{fr ? "Autres données publiées" : "More data"}</h2>
        <ul className="space-y-4">{autres.map(([path, label, file]) => <li key={file} id={file}>
          <a href={path}>{label}</a><br />
          {fr ? "Date de référence" : "Reference date"} {dateLongue(references[file].date_reference, l)} · <a href={"/data/" + file + ".csv"} download aria-label={label + " CSV"}>CSV</a> · <a href={"/data/observatoire/" + file + ".json"} download aria-label={label + " JSON"}>JSON</a></li>)}</ul>
      </section>
      <p className="mt-10">{fr ? "Pour citer ces calculs, indiquez Guide Assurance, le nom du tableau, son millésime et la source d’origine." : "To cite these calculations, include Guide Assurance, the table title, year and original source."} <a href={fr ? "/methodologie/" : "/en/methodology/"}>{fr ? "Méthodologie" : "Methodology"}</a></p>
      <p className="maj">{fr ? "Mis à jour le " : "Updated on "}{dateLongue(maj,l)}.</p>
    </div></main>
    <SiteFooter locale={l} altPath={autre} />
  </div>;
}
