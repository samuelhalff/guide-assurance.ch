"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import * as F from "@/lib/engines/frontaliers";
import * as P from "@/lib/engines/primes";
import primes from "@/data/primes-eu-fr-2027.json";
import { dateLongue, type Locale } from "@/lib/i18n";
import { suivre } from "@/lib/analytics";
import { Case } from "@/components/controle-case";
import { ChoixBoutons } from "@/components/controle-boutons";
import { Depliable } from "@/components/controle-depliable";
import { CtaDemande } from "@/components/demande/cta-demande";
import { TEXTE_CTA, ecrirePreremplissage, lienDemande, rappelSousCondition } from "@/lib/demande";
import { outils } from "@/lib/nav";
import { cn } from "cn";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { INSECABLE as NB, ESPACE_FINE as T } from "@/lib/nombres";
import { BarreFlottante } from "@/components/demande/barre-demande";

/* Simulateur frontalier : le foyer se décrit personne par personne, comme dans le comparateur de primes
   (comparateur-primes.tsx). Calcul : src/lib/engines/frontaliers.ts (comparerFoyer). Résultat instantané, sans bouton.
   Tout reste dans le navigateur : aucune saisie n'est envoyée ni mise dans l'adresse, la mesure ne reçoit qu'un événement
   « simulateur_utilise » sans valeur. Les primes sont triées par montant, seul critère affiché (docs/decisions.md §0 bis). */
const D = primes as unknown as F.DonneesPrimes;
const ANNEE = 2027;
const MAX_PERSONNES = 6;
/* Nombres formatés sans Intl : l'ICU de Node (build) et celle du navigateur diffèrent pour fr-CH (apostrophe ou
   espace fine), ce qui casse l'hydratation (erreur React 418). FR : espace fine et virgule ; EN : virgule et point. */
const grouper = (x: number, d: number, mille: string, dec: string) => {
  const v = Number.isFinite(x) ? x : 0;
  const [e, f] = Math.abs(v).toFixed(d).split(".");
  const s = e.replace(/\B(?=(\d{3})+(?!\d))/g, mille) + (f ? dec + f : "");
  return v < 0 && Number(Math.abs(v).toFixed(d)) !== 0 ? `-${s}` : s;
};
const nfFr = (x: number, d = 0) => grouper(x, d, T, ",");
const nfEn = (x: number, d = 0) => grouper(x, d, ",", ".");

type PersonneUI = { id: number; enfant: boolean; naissance: string; situation: F.Situation; revenu: string; moinsDe8h: boolean };
type SituationUI = F.Situation;
const SITUATIONS: SituationUI[] = ["sans", "suisse", "france", "autre"];

const TXT = {
  fr: {
    etape: "Où en êtes-vous ?",
    commence: "Je commence en Suisse",
    commenceAide: "ou je reprends après un chômage en France",
    fait: "J’ai déjà choisi",
    faitAide: "le résultat est alors indicatif",
    foyer: "Votre foyer",
    foyerAide: "Ajoutez chaque personne qui vit avec vous. Le calcul suit chaque changement.",
    vous: "Vous, frontalier",
    adulte: (n: number) => `Adulte ${n}`,
    enfant: (n: number) => `Enfant ${n}`,
    retirer: "Retirer",
    naissance: "Année de naissance",
    revenu: "Revenus 2025 (€)",
    revenuAide: "Salaires nets et autres revenus de 2025, ceux que vous déclarez à l’Urssaf.",
    quelMontant: "Quel montant indiquer ?",
    quelMontantTexte:
      "La cotisation 2027 se calcule sur les revenus de 2025 que vous déclarez à l’Urssaf, catégorie par catégorie : salaires nets, puis revenus fonciers, capitaux mobiliers, plus-values et pensions. Le revenu fiscal de référence de votre avis d’impôt 2026 sert de contrôle. Le calcul suit la méthode du",
    simulateurUrssaf: "simulateur public de l’Urssaf",
    moins8h: "Moins de 8 heures par semaine chez son employeur",
    moins8hAide: "Sinon, l’assurance accidents de l’employeur couvre les accidents et la prime LAMal se calcule sans accident.",
    situation: "Situation",
    situations: { sans: "Sans activité", suisse: "Travaille en Suisse", france: "Travaille en France", autre: "Autre cas" } as Record<SituationUI, string>,
    notes: {
      sans: "Elle suit votre choix : une prime chez le même assureur avec la LAMal, aucune cotisation avec l’assurance française.",
      suisse: "Elle a son propre droit d’option et déclare ses revenus à part. Le simulateur suppose que vous choisissez tous les deux le même système.",
      france: "Elle relève du régime français, comme les enfants du foyer, qui y sont rattachés en priorité.",
      autre: "À son compte, au chômage ou à la retraite, son affiliation dépend de sa situation. Elle n’est pas comptée ici.",
    } as Record<SituationUI, string>,
    ajouterAdulte: "Un adulte",
    ajouterEnfant: "Un enfant",
    verifier: `Indiquez une année de naissance entre ${ANNEE - 120} et ${ANNEE}.`,
    enFrancs: (tx: string) => `Payé en francs${T}? Divisez le montant par ${tx}, le taux de change retenu plus bas.`,
    classe: { adulte: "tarif adulte en 2027", jeune: "tarif jeune adulte (19 à 25 ans) en 2027", enfant: "tarif enfant (18 ans ou moins) en 2027" } as Record<F.Classe, string>,
    change: "Taux de change indicatif",
    changeLabel: "1 euro vaut (en francs)",
    changeAide: "Hypothèse de calcul du 22.11.2026. Vous pouvez saisir votre propre taux. Chaque montant reste aussi donné dans sa monnaie d’origine.",
    resultat: "Ce que paierait votre foyer en 2027",
    france: "Assurance maladie française",
    lamal: "LAMal",
    parAn: "par an",
    environ: "≈",
    enEuros: (an: string, mois: string, cot: string) => `Soit ${an} par an (${mois} par mois), ${cot}.`,
    cotisations: (n: number) => (n > 1 ? `${n} cotisations, une par frontalier` : "votre seule cotisation"),
    des: "dès",
    mediane: (x: string, max: string, n: number) => `Prime médiane ${x}, la plus haute ${max}${n > 1 ? ", tout le foyer chez le même assureur" : ""}.`,
    attente: "Indiquez votre année de naissance et vos revenus pour voir le résultat.",
    aCompleter: (l: string[]) => `Pour voir le résultat, complétez${T}: ${l.join(`${T}; `)}.`,
    manqueNaissance: "année de naissance",
    manqueRevenu: "revenus 2025 (0 si aucun)",
    manqueTaux: "taux de change (1 euro en francs)",
    tauxInvalide: "Indiquez le nombre de francs pour un euro, par exemple 0,93.",
    verdictPlus: (x: string) => `Pour ce foyer, la LAMal coûte au moins ${x} de plus par an que l’assurance française, même avec la prime la plus basse de la liste.`,
    verdictMixte: (a: string, b: string) => `Avec la prime la plus basse, la LAMal coûte ${a} de moins par an que l’assurance française ; avec une prime médiane, ${b} de plus.`,
    verdictMoins: (x: string) => `Pour ce foyer, la LAMal coûte ${x} de moins par an, même avec une prime médiane.`,
    dejaChoisi:
      "Comme vous avez déjà choisi, ce comparatif est indicatif. Le choix ne se refait qu’en cas de nouvelle première activité en Suisse, de reprise après un régime étranger, d’installation en France ou de passage à la retraite.",
    qui: "Qui est compté",
    quiLamal: "Avec la LAMal, une prime pour :",
    accidentOui: "avec accident",
    accidentNon: "sans accident",
    quiFrance: (n: number, proches: boolean) =>
      `Avec l’assurance française, le foyer paie ${n > 1 ? `${n} cotisations, une par frontalier` : "votre cotisation"}${proches ? ", et les proches sans activité sont rattachés sans frais" : ""}.`,
    horsChoix: (l: string) => `Dans les deux cas, ces personnes sont assurées en France par l’activité d’un adulte du foyer${T}: ${l}.`,
    horsCalcul: (l: string) => `Non compté, car son affiliation dépend de sa situation${T}: ${l}.`,
    provisoire: (l: string) => `Chiffres 2027 provisoires côté français au ${dateLongue(F.PROVISOIRE_VERIFIE_LE, "fr")}, date de notre dernière vérification${T}: ${l}.`,
    caption: (n: number) => `Primes LAMal 2027 du foyer chez chacun des ${n} assureurs, triées de la plus basse à la plus haute.`,
    thAssureur: "Assureur",
    thMois: "CHF / mois",
    thAn: "CHF / an",
    source:
      "Sources : OFSP, primes 2027 des assurés résidant en France (Prämien_EU), opendata.swiss, mise à jour du 29.09.2026 ; Urssaf, cotisation maladie des frontaliers (page mise à jour le 24.09.2026). Franchise de 300 CHF pour les adultes et jeunes adultes, de 0 CHF pour les enfants (art. 101a et 103 OAMal). Une seule prime par assureur pour toute la France : le département de résidence ne change pas le calcul.",
    barre: (fr: string, ch: string) => `France ≈ ${fr} · LAMal dès ${ch}`,
  },
  en: {
    ctaHaut: "Get help with my choice",
    etape: "Where are you now?",
    commence: "I am starting in Switzerland",
    commenceAide: "or returning to work after unemployment in France",
    fait: "I have already chosen",
    faitAide: "the result is then only indicative",
    foyer: "Your household",
    foyerAide: "Add each person who lives with you. The result follows every change.",
    vous: "You, cross-border worker",
    adulte: (n: number) => `Adult ${n}`,
    enfant: (n: number) => `Child ${n}`,
    retirer: "Remove",
    naissance: "Year of birth",
    revenu: "2025 income (€)",
    revenuAide: "Net salaries and other 2025 income, as declared to Urssaf.",
    quelMontant: "Which amount should you enter?",
    quelMontantTexte:
      "The 2027 contribution is calculated on the 2025 income you declare to Urssaf, category by category: net salaries, then property income, investment income, capital gains and pensions. The reference tax income (revenu fiscal de référence) on your 2026 tax notice is a check. The calculation follows the method of the",
    simulateurUrssaf: "Urssaf public calculator",
    moins8h: "Works less than 8 hours a week for their employer",
    moins8hAide: "Otherwise, the employer’s accident insurance covers accidents and the LAMal premium is calculated without accident cover.",
    situation: "Situation",
    situations: { sans: "Not working", suisse: "Works in Switzerland", france: "Works in France", autre: "Other case" } as Record<SituationUI, string>,
    notes: {
      sans: "They follow your choice: a premium with the same insurer under LAMal, no contribution under French health insurance.",
      suisse: "They have their own right of option and declare their income separately. The calculator assumes you both choose the same system.",
      france: "They are covered by the French system, like the household’s children, who are attached to it first.",
      autre: "Self-employed, unemployed or retired: their cover depends on their situation, so they are not counted here.",
    } as Record<SituationUI, string>,
    ajouterAdulte: "An adult",
    ajouterEnfant: "A child",
    verifier: `Enter a year of birth between ${ANNEE - 120} and ${ANNEE}.`,
    enFrancs: (tx: string) => `Paid in francs? Divide the amount by ${tx}, the exchange rate used below.`,
    classe: { adulte: "adult rate in 2027", jeune: "young adult rate (19 to 25) in 2027", enfant: "child rate (18 or under) in 2027" } as Record<F.Classe, string>,
    change: "Assumed exchange rate",
    changeLabel: "1 euro is worth (in francs)",
    changeAide: "Calculation assumption dated 22.11.2026. You can enter your own rate. Each amount is also shown in its original currency.",
    resultat: "What your household would pay in 2027",
    france: "French health insurance",
    lamal: "LAMal",
    parAn: "per year",
    environ: "≈",
    enEuros: (an: string, mois: string, cot: string) => `That is ${an} a year (${mois} a month), ${cot}.`,
    cotisations: (n: number) => (n > 1 ? `${n} contributions, one per cross-border worker` : "your contribution alone"),
    des: "from",
    mediane: (x: string, max: string, n: number) => `Median premium ${x}, highest ${max}${n > 1 ? ", whole household with the same insurer" : ""}.`,
    attente: "Enter your year of birth and your income to see the result.",
    aCompleter: (l: string[]) => `To see the result, fill in: ${l.join("; ")}.`,
    manqueNaissance: "year of birth",
    manqueRevenu: "2025 income (0 if none)",
    manqueTaux: "exchange rate (1 euro in francs)",
    tauxInvalide: "Enter the number of francs for one euro, for example 0.93.",
    verdictPlus: (x: string) => `For this household, LAMal costs at least ${x} more per year than French health insurance, even with the lowest premium on the list.`,
    verdictMixte: (a: string, b: string) => `With the lowest premium, LAMal costs ${a} less per year than French health insurance; with a median premium, ${b} more.`,
    verdictMoins: (x: string) => `For this household, LAMal costs ${x} less per year, even with a median premium.`,
    dejaChoisi:
      "As you have already chosen, this comparison is only an indication. The choice can be made again only if you start a new first job in Switzerland, return to work after a foreign scheme, move to France or retire.",
    qui: "Who is counted",
    quiLamal: "With LAMal, one premium for:",
    accidentOui: "with accident cover",
    accidentNon: "without accident cover",
    quiFrance: (n: number, proches: boolean) =>
      `With French health insurance, the household pays ${n > 1 ? `${n} contributions, one per cross-border worker` : "your contribution"}${proches ? ", and relatives not in paid work are attached at no cost" : ""}.`,
    horsChoix: (l: string) => `In both cases, these people are covered in France through an adult’s work in France: ${l}.`,
    horsCalcul: (l: string) => `Not counted, because their cover depends on their situation: ${l}.`,
    provisoire: (l: string) => `Provisional 2027 figures on the French side as of ${dateLongue(F.PROVISOIRE_VERIFIE_LE, "en")}, the date of our last check: ${l}.`,
    caption: (n: number) => `2027 LAMal premiums for the household with each of the ${n} insurers, sorted from lowest to highest.`,
    thAssureur: "Insurer",
    thMois: "CHF / month",
    thAn: "CHF / year",
    source:
      "Sources: FOPH (OFSP), 2027 premiums for insured persons living in France (Prämien_EU), opendata.swiss, update of 29.09.2026; Urssaf, health contribution for cross-border workers (page updated on 24.09.2026). Deductible of CHF 300 for adults and young adults, CHF 0 for children (art. 101a and 103 OAMal). Each insurer has a single premium for the whole of France, so your département does not change the calculation.",
    barre: (fr: string, ch: string) => `France ≈ ${fr} · LAMal from ${ch}`,
  },
};

const QUI_EN = (q: string) => (q === "Vous" ? "You" : q.replace(/^Adulte (\d+)$/, "Adult $1").replace(/^Enfant (\d+)$/, "Child $1"));
const PROVISOIRE_EN: Record<string, string> = {
  "taux 2027 non confirmé tant que la LFSS 2027 n’est pas votée": "2027 rate not confirmed until the French 2027 social security financing act (LFSS) is passed",
  "PASS 2027 annoncé, arrêté à paraître": "2027 social security ceiling (PASS) announced, decree still to be published",
};


function Pastilles<V extends string>({ nom, valeurs, val, choisir, label, classe = "" }: {
  nom: string; valeurs: readonly V[]; val: V; choisir: (x: V) => void; label: (x: V) => React.ReactNode; classe?: string;
}) {
  return (
    <ChoixBoutons
      name={nom}
      variante="pastille"
      className={`pastilles ${classe}`}
      value={val}
      onChange={choisir}
      options={valeurs.map((x) => ({ value: x, label: label(x) }))}
    />
  );
}

export function SimulateurFrontalier({ locale = "fr" }: { locale?: Locale }) {
  const isEn = locale === "en";
  const t = TXT[locale];
  const nf = isEn ? nfEn : nfFr;
  const chf = (x: number) => (isEn ? `CHF${NB}${nf(x)}` : `${nf(x)}${NB}CHF`);
  const eur = (x: number) => (isEn ? `€${nf(x)}` : `${nf(x)}${NB}€`);
  const qui = (q: string) => (isEn ? QUI_EN(q) : q);

  /* Le public du simulateur habite surtout en France : pas d'offre de rappel avant la condition de résidence
     (lib/demande.ts) ; le résultat reste entier, la condition et les ressources suivent le verdict (CtaDemande). */
  const offreRappel = !rappelSousCondition("frontaliers");
  const [etape, setEtape] = useState<"ouvert" | "fait">("ouvert");
  const [personnes, setPersonnes] = useState<PersonneUI[]>([{ id: 1, enfant: false, naissance: "", situation: "suisse", revenu: "", moinsDe8h: false }]);
  const exemple = F.cotisationFR(60000, 2027);
  const [tx, setTx] = useState("0.93");
  /* Années quittées (blur) : l'erreur d'année s'affiche après la saisie, jamais pendant les premiers chiffres. */
  const [quittes, setQuittes] = useState<number[]>([]);
  const [barre, setBarre] = useState(false);
  const ctaRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const resultatRef = useRef<HTMLElement>(null);

  const maj = (id: number, ch: Partial<PersonneUI>) => setPersonnes((cur) => cur.map((p) => (p.id === id ? { ...p, ...ch } : p)));
  const ajouter = (enfant: boolean) =>
    setPersonnes((cur) => (cur.length >= MAX_PERSONNES ? cur : [...cur, { id: Math.max(...cur.map((x) => x.id)) + 1, enfant, naissance: "", situation: "sans", revenu: "", moinsDe8h: false }]));

  /* Saisie complète exigée (F.validerSaisie) : chaque année, le revenu de chaque frontalier (zéro compris, jamais un
     champ vide pris pour zéro) et le taux de change. Tant qu'il manque un champ, aucun chiffre ni verdict. */
  const lues = personnes.map((p) => {
    const annee = parseInt(p.naissance, 10);
    const ok = p.naissance.length === 4 && P.anneeValide(annee, ANNEE);
    const erreur = p.naissance.length > 0 && !ok && (p.naissance.length === 4 || quittes.includes(p.id));
    return { ...p, annee, ok, erreur, cl: ok ? F.classe(annee, ANNEE) : null };
  });
  const saisie = useMemo(() => F.validerSaisie(personnes, tx, ANNEE), [personnes, tx]);
  const c = useMemo(() => (saisie.foyer ? F.comparerFoyer(D, saisie.foyer) : null), [saisie]);
  const pret = Boolean(c);
  const commence = personnes.some((p) => p.naissance || p.revenu.trim());
  const tauxLu = F.lireTaux(tx);

  /* Mesure : un seul événement, au premier changement de saisie (aucune valeur n'est envoyée). */
  const monte = useRef(false);
  const suivi = useRef(false);
  useEffect(() => {
    if (!monte.current) { monte.current = true; return; }
    if (!suivi.current) { suivi.current = true; suivre("simulateur_utilise"); }
  }, [personnes, tx, etape]);

  /* Barre collante (mobile) : dès que le bouton du résultat est hors de l'écran ; elle porte les deux montants, qui suivent
     chaque saisie, pour que le résultat reste visible pendant qu'on remplit le formulaire. */
  useEffect(() => {
    const el = ctaRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([x]) => setBarre(!x.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, [pret]);

  /* Préremplissage du formulaire (sessionStorage) : situation → besoin, année du frontalier, taille du foyer (4 = « 4+ »).
     Aucun revenu ni montant n'est transmis. */
  function prerempli() {
    const p1 = lues[0];
    ecrirePreremplissage({
      porte: "frontaliers",
      besoin: [etape === "ouvert" ? "nouvel-emploi" : "changement"],
      ...(p1.ok ? { birthYear: p1.annee } : {}),
      householdSize: Math.min(4, Math.max(1, personnes.length)),
    });
  }
  const txAffiche = (tauxLu === null ? tx : String(tauxLu)).replace(".", isEn ? "." : ",");

  const nAdulte = (k: number) => lues.slice(0, k + 1).filter((p, i) => i === 0 || !p.enfant).length;
  const nEnfant = (k: number) => lues.slice(0, k + 1).filter((p, i) => i > 0 && p.enfant).length;
  const titrePersonne = (k: number) => (k === 0 ? t.vous : lues[k].enfant ? t.enfant(nEnfant(k)) : t.adulte(nAdulte(k)));
  const manques = saisie.manques.map((m) => {
    if (m.champ === "taux") return t.manqueTaux;
    const k = personnes.findIndex((p) => p.id === m.id);
    return `${titrePersonne(k)}${isEn ? ": " : `${T}: `}${m.champ === "revenu" ? t.manqueRevenu : t.manqueNaissance}`;
  });

  let verdict = "";
  if (c) {
    const e = c.ecart.min, m = c.ecart.mediane;
    verdict = e > 0 ? t.verdictPlus(chf(e)) : m > 0 ? t.verdictMixte(chf(-e), chf(m)) : t.verdictMoins(chf(-m));
  }
  const nF = c?.france.detail.length ?? 0;
  const mx = c?.lamal.max ?? 1;
  const provisoires = c?.france.detail[0]?.provisoire ?? [];

  return (
    <>
      {offreRappel ? <div className="cta-haut-outil">
        <a data-slot="button" className={cn(buttonVariants(), "max-[719px]:justify-between")} href={lienDemande(locale, "frontaliers")} onClick={prerempli}>
          {TEXTE_CTA[locale].bouton}
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11M11 5l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
        </a>
        <p>{TEXTE_CTA[locale].rassurance}</p>
      </div> : null}

      <div className="ph-sensitive outil outil-simulateur outil-frontalier" data-ph-mask>
        <form ref={formRef} className="form" onSubmit={(ev) => ev.preventDefault()} noValidate>
          <Card><CardContent>
          <fieldset>
            <legend>{t.etape}</legend>
            <Pastilles
              nom="sf-etape"
              classe="pastilles-2 pastilles-texte"
              valeurs={["ouvert", "fait"] as const}
              val={etape}
              choisir={setEtape}
              label={(x) => (x === "ouvert" ? <>{t.commence}<small>{t.commenceAide}</small></> : <>{t.fait}<small>{t.faitAide}</small></>)}
            />
          </fieldset>

          <fieldset>
            <legend>{t.foyer}</legend>
            <p className="note-outil foyer-aide">{t.foyerAide}</p>
            {lues.map((p, k) => {
              const titre = titrePersonne(k);
              const frontalier = k === 0 || (!p.enfant && p.situation === "suisse");
              return (
                <fieldset className="personne" key={p.id}>
                  <legend>
                    {titre}
                    {k > 0 ? (
                      <Button type="button" variant="texte" size="texte" onClick={() => setPersonnes((cur) => cur.filter((x) => x.id !== p.id))}>
                        {t.retirer}
                      </Button>
                    ) : null}
                  </legend>
                  <div className="ligne">
                    <div className="champ">
                      <label htmlFor={`sf-n-${p.id}`}>{t.naissance}</label>
                      <Input
                        id={`sf-n-${p.id}`}
                        inputMode="numeric"
                        placeholder={`${isEn ? "e.g." : "ex."} ${p.enfant ? "2016" : "1988"}`}
                        value={p.naissance}
                        aria-describedby={`sf-cl-${p.id}`}
                        aria-invalid={p.erreur || undefined}
                        onFocus={() => setQuittes((q) => q.filter((x) => x !== p.id))}
                        onBlur={() => setQuittes((q) => (q.includes(p.id) ? q : [...q, p.id]))}
                        onChange={(e) => maj(p.id, { naissance: e.target.value.trim() })}
                      />
                    </div>
                    {frontalier ? (
                      <div className="champ">
                        <label htmlFor={`sf-r-${p.id}`}>{t.revenu}</label>
                        <ChampRevenu id={`sf-r-${p.id}`} aide={`sf-ra-${p.id}`} valeur={p.revenu} locale={locale} onValeur={(revenu) => maj(p.id, { revenu })} />
                        <small className="aide-champ" id={`sf-ra-${p.id}`}>{t.enFrancs(txAffiche)}</small>
                      </div>
                    ) : null}
                  </div>
                  <p className={p.erreur ? "erreur-champ" : "note-outil classe"} id={`sf-cl-${p.id}`} role="status">
                    {p.erreur ? t.verifier : p.cl ? t.classe[p.cl] : frontalier ? t.revenuAide : NB}
                  </p>
                  {k === 0 ? (
                    <Depliable className="aide-revenus" titre={t.quelMontant}>
                      <p>
                        {t.quelMontantTexte}{" "}
                        <a href="https://mon-entreprise.urssaf.fr/simulateurs/cotisation-maladie-frontalier-suisse" rel="noopener">{t.simulateurUrssaf}</a>.
                      </p>
                    </Depliable>
                  ) : null}
                  {k > 0 && !p.enfant ? (
                    <>
                      <p className="sous-q">{t.situation}</p>
                      <Pastilles
                        nom={`sf-s-${p.id}`}
                        classe="pastilles-4"
                        valeurs={SITUATIONS}
                        val={p.situation}
                        choisir={(x) => maj(p.id, { situation: x })}
                        label={(x) => t.situations[x]}
                      />
                      {p.situation === "autre" ? <Alert variant="attention" className="provisoire">{t.notes[p.situation]}</Alert> : <p className="note-outil">{t.notes[p.situation]}</p>}
                    </>
                  ) : null}
                  {frontalier ? (
                    <Case checked={p.moinsDe8h} onChange={(c) => maj(p.id, { moinsDe8h: c })}>
                      {t.moins8h}<small>{t.moins8hAide}</small>
                    </Case>
                  ) : null}
                </fieldset>
              );
            })}
            {personnes.length < MAX_PERSONNES ? (
              <div className="ajouts">
                <Button type="button" variant="pointille" size="bloc" className="ajouter-personne" onClick={() => ajouter(false)} aria-label={isEn ? "Add an adult" : "Ajouter un adulte"}>+ {t.ajouterAdulte}</Button>
                <Button type="button" variant="pointille" size="bloc" className="ajouter-personne" onClick={() => ajouter(true)} aria-label={isEn ? "Add a child" : "Ajouter un enfant"}>+ {t.ajouterEnfant}</Button>
              </div>
            ) : null}
          </fieldset>

          <fieldset className="dernier">
            <Depliable className="taux-change" titre={<>{t.change}{isEn ? ": " : `${T}: `}{tx.replace(".", isEn ? "." : ",")}</>}>
              <div className="champ">
                <label htmlFor="sf-tx">{t.changeLabel}</label>
                <Input id="sf-tx" inputMode="decimal" value={tx} aria-invalid={tauxLu === null || undefined} aria-describedby="sf-tx-aide" onChange={(e) => setTx(e.target.value)} />
                <span className="aide" id="sf-tx-aide">{tauxLu === null ? t.tauxInvalide : t.changeAide}</span>
              </div>
            </Depliable>
          </fieldset>
          </CardContent></Card>
        </form>

        <section className="apercu" ref={resultatRef}>
          <h2 className="titre-resultat">{t.resultat}</h2>
          {c ? (
            <div className="duel duel-serre">
              <Card size="sm" className="duel-option row-span-3 grid grid-rows-subgrid gap-y-0">
                <CardContent className="row-span-3 grid grid-rows-subgrid">
                <h3>{t.france}</h3>
                <div className="prix"><small className="des">{t.environ}</small> {chf(c.france.chf)} <small>{t.parAn}</small></div>
                <p>{t.enEuros(eur(c.france.eur), eur(c.france.mensuelEur), t.cotisations(nF))}</p>
                </CardContent>
              </Card>
              <Card size="sm" className="duel-option row-span-3 grid grid-rows-subgrid gap-y-0">
                <CardContent className="row-span-3 grid grid-rows-subgrid">
                <h3>{t.lamal}</h3>
                <div className="prix"><small className="des">{t.des}</small> {chf(Math.round(c.lamal.min * 12))} <small>{t.parAn}</small></div>
                <p>{t.mediane(chf(Math.round(c.lamal.mediane * 12)), chf(Math.round(c.lamal.max * 12)), c.assuresCH.length)}</p>
                </CardContent>
              </Card>
            </div>
          ) : null}
          {c && etape === "fait" ? <Alert variant="attention" className="provisoire">{t.dejaChoisi}</Alert> : null}
          {/* Seule ligne annoncée aux lecteurs d'écran : la phrase d'attente, puis la synthèse (même nœud, toujours présent). */}
          <div aria-live="polite">
            {c ? <Alert variant="info" className="verdict">{verdict}</Alert> : <p className="attente">{commence && manques.length ? t.aCompleter(manques) : t.attente}</p>}
          </div>
          {!c ? (
            <Card size="sm">
              <CardContent>
                <h3>{isEn ? "Example for one cross-border worker" : "Exemple pour un frontalier"}</h3>
                <p>{isEn
                  ? `With €60,000 of 2025 income, the estimated 2027 Urssaf contribution is ${eur(exemple.annuelle)} a year. The rate and allowance are provisional.`
                  : `Pour 60 000 € de revenus en 2025, la cotisation Urssaf 2027 est estimée à ${eur(exemple.annuelle)} par an. Le taux et l’abattement sont provisoires.`}</p>
                <p className="note-outil">{isEn
                  ? "The comparison shows your household’s annual LAMal premiums in francs alongside its French contribution in euros and francs."
                  : "Vous verrez les primes LAMal annuelles de votre foyer en francs et sa cotisation française en euros et en francs."}</p>
              </CardContent>
            </Card>
          ) : null}
          {c ? (
            <>
              <div ref={ctaRef}>
                <CtaDemande locale={locale} porte="frontaliers" emplacement="frontalier" onClick={prerempli} ici={outils(locale).simulateur} />
              </div>

              <Card size="sm" className="qui">
                <CardHeader><CardTitle><h3>{t.qui}</h3></CardTitle></CardHeader>
                <CardContent>
                <p>{t.quiLamal}</p>
                <ul>
                  {c.assuresCH.map((p) => (
                    <li key={p.qui}>
                      {qui(p.qui)} ({t.classe[p.classe]}){p.role === "frontalier" ? `, ${p.accident ? t.accidentOui : t.accidentNon}` : ""}
                    </li>
                  ))}
                </ul>
                <p>{t.quiFrance(nF, c.assuresCH.length > nF)}</p>
                {c.horsChoix.length ? <p>{t.horsChoix(c.horsChoix.map((p) => qui(p.qui)).join(", "))}</p> : null}
                {c.horsCalcul.length ? <p>{t.horsCalcul(c.horsCalcul.map((p) => qui(p.qui)).join(", "))}</p> : null}
                </CardContent>
              </Card>
              {provisoires.length ? <Alert variant="attention" className="provisoire">{t.provisoire(provisoires.map((x) => (isEn ? PROVISOIRE_EN[x] ?? x : x)).join(isEn ? "; " : `${T}; `))}</Alert> : null}

              <Table variant="chiffres">
                <TableCaption>{t.caption(c.lamal.liste.length)}</TableCaption>
                <TableHeader>
                  <TableRow><TableHead scope="col">{t.thAssureur}</TableHead><TableHead scope="col">{t.thMois}</TableHead><TableHead scope="col">{t.thAn}</TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {c.lamal.liste.map((r) => (
                    <TableRow key={r.no}>
                      <TableCell>{r.nom}<span className="barre" style={{ width: `${Math.round((r.mensuel / mx) * 100)}%` }} /></TableCell>
                      <TableCell>{nf(r.mensuel, 2)}</TableCell>
                      <TableCell>{nf(Math.round(r.annuel))}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <p className="source-outil">{t.source}</p>
            </>
          ) : null}
        </section>
      </div>

      {/* Barre du bas : règle commune (BarreFlottante : fermeture, cachée près d'un champ ou au focus). Nom accessible
          = texte visible (pas d'aria-label). */}
      {c ? (
        <BarreFlottante locale={locale} visible={barre} className="barre-frontalier">
          <ResumeBarre texte={t.barre(chf(c.france.chf), chf(Math.round(c.lamal.min * 12)))} onClick={() => resultatRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })} />
          {offreRappel ? <a data-slot="button" className={buttonVariants({ size: "barre" })} href={lienDemande(locale, "frontaliers")} onClick={prerempli}>{TEXTE_CTA[locale].bouton}</a> : null}
        </BarreFlottante>
      ) : null}
    </>
  );
}

/* Champ du revenu : la saisie est gardée telle quelle, sans troncature ni filtre, et jugée entière par
   F.lireMontant ; un format non admis est signalé, jamais réinterprété. Composant sans état, testé
   (tests/composants.test.mts). */
export function ChampRevenu({ id, aide, valeur, onValeur, locale = "fr" }: { id: string; aide: string; valeur: string; onValeur: (v: string) => void; locale?: Locale }) {
  return (
    <Input
      id={id}
      inputMode="decimal"
      placeholder={locale === "en" ? "e.g. 55000" : "ex. 55 000"}
      value={valeur}
      aria-describedby={aide}
      aria-invalid={(valeur.trim() !== "" && F.lireMontant(valeur) === null) || undefined}
      onChange={(e) => onValeur(e.target.value)}
    />
  );
}

/* Résumé de la barre du bas : le nom accessible est le texte visible (pas d'aria-label). Testé (tests/composants.test.mts). */
export function ResumeBarre({ texte, onClick }: { texte: string; onClick: () => void }) {
  return (
    <Button type="button" variant="nu" size="texte" className="barre-resume block h-6.5 truncate px-0 py-1 text-left font-semibold leading-[18px] text-encre tabular-nums" onClick={onClick}>
      {texte}
    </Button>
  );
}
