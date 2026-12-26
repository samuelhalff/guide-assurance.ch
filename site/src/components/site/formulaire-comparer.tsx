"use client";
import { useRef, useState } from "react";
import { outils } from "@/lib/nav";
import { suivre, type Evenement } from "@/lib/analytics";
import type { Locale } from "@/lib/i18n";
import * as P from "@/lib/engines/primes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/* Formulaire court du comparateur LAMal (NPA ou localité + année de naissance), partagé par l'accueil (accueil-feuille.tsx)
   et la tête des pages produit santé. Il mène au comparateur avec le profil après le # (format de P.ecrireHashProfil :
   #npa=1053&lieu=VD.2&p=1990.300), relu puis retiré de l'adresse par le comparateur. La région n'y figure que si la
   saisie la désigne sans doute possible (P.hashEntree) : sinon le comparateur demande la commune. Sans JavaScript, les
   champs n'ont pas de name : le bouton mène au comparateur sans rien dans l'adresse. */
const TXT = {
  fr: {
    form: "Comparer les primes LAMal 2027",
    lieu: "NPA ou localité",
    lieuPh: "1201 ou Lausanne",
    annee: "Année de naissance",
    anneePh: "ex. 1990",
    voir: "Voir les primes 2027",
    defaut: "Calcul avec la franchise la plus basse. Couverture accident seulement pour les enfants et dès 65 ans. Modifiable dans les résultats.",
    anneeErr: "Indiquez l’année à quatre chiffres, par exemple 1990.",
  },
  en: {
    form: "Compare 2027 LAMal premiums",
    lieu: "Postcode or town",
    lieuPh: "1201 or Lausanne",
    annee: "Year of birth",
    anneePh: "e.g. 1990",
    voir: "See 2027 premiums",
    defaut: "Calculated with the lowest deductible. Accident cover only for children and from age 65. You can change this in the results.",
    anneeErr: "Enter a four-digit year, for example 1990.",
  },
} as const;

let indexNpa: Promise<P.IndexNpa> | null = null;
function chargerIndex() {
  if (!indexNpa) {
    indexNpa = fetch("/data/primes-2027/npa.json").then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<P.IndexNpa>;
    });
    indexNpa.catch(() => (indexNpa = null));
  }
  return indexNpa;
}

type Libelles = { form: string; voir: string };

/* Un seul anneau de focus, à l'encre (et non le halo bleu du composant Input, qui jurait avec le bouton rouge). */
const FOCUS =
  "focus-visible:border-foreground focus-visible:ring-1 focus-visible:ring-foreground aria-invalid:focus-visible:border-destructive aria-invalid:focus-visible:ring-2 aria-invalid:focus-visible:ring-destructive dark:aria-invalid:focus-visible:border-destructive dark:aria-invalid:focus-visible:ring-destructive";

export function FormulaireComparer({
  locale = "fr",
  idBase = "lp",
  evenement = "comparateur_produit",
  libelles,
}: {
  locale?: Locale;
  idBase?: string;
  evenement?: Extract<Evenement, "comparateur_produit" | "comparateur_accueil">;
  libelles?: Libelles;
}) {
  const t = { ...TXT[locale], ...libelles };
  const cible = outils(locale).comparateur;
  const [lieu, setLieu] = useState("");
  const [annee, setAnnee] = useState("");
  const [index, setIndex] = useState<P.IndexNpa | null>(null);
  const [erreur, setErreur] = useState(false);
  const anneeRef = useRef<HTMLInputElement>(null);

  const charger = () => {
    if (!index) chargerIndex().then(setIndex, () => {});
  };
  const sugg = index && lieu.trim().length >= 2 ? P.suggestions(index, lieu) : [];

  async function envoyer(e: React.FormEvent) {
    e.preventDefault();
    const a = parseInt(annee, 10);
    const anneeOk = annee.length === 4 && P.anneeValide(a);
    if (annee && !anneeOk) {
      setErreur(true);
      anneeRef.current?.focus();
      return;
    }
    const idx = lieu.trim() ? (index ?? (await chargerIndex().catch(() => null))) : null;
    const h = P.hashEntree(idx, lieu, anneeOk ? a : null);
    suivre(evenement, undefined, true);
    window.location.assign(h ? `${cible}#${h}` : cible);
  }

  return (
    <form className="comparer ph-sensitive" data-ph-mask action={cible} method="get" onSubmit={envoyer} noValidate aria-label={t.form}>
      <noscript>
        <p className="comparer-defaut">{locale === "fr"
          ? "Sans JavaScript, vos saisies ne sont pas transmises. Consultez les primes repères ou activez JavaScript et saisissez vos données dans le comparateur."
          : "Without JavaScript your entries are not passed on. View the reference premiums or enable JavaScript and enter your details in the comparison tool."}</p>
      </noscript>
      <div className="comparer-champs">
        <div className="champ">
          <label htmlFor={`${idBase}-lieu`}>{t.lieu}</label>
          <Input
            id={`${idBase}-lieu`}
            list={`${idBase}-lieux`}
            className={FOCUS}
            autoComplete="postal-code"
            autoCapitalize="words"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="next"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                anneeRef.current?.focus();
              }
            }}
            placeholder={t.lieuPh}
            value={lieu}
            onFocus={charger}
            onChange={(e) => {
              setLieu(e.target.value);
              charger();
            }}
          />
          <datalist id={`${idBase}-lieux`}>
            {sugg.map((s) => (
              <option key={`${s.npa}${s.canton}${s.region}`} value={s.libelle} />
            ))}
          </datalist>
        </div>
        <div className="champ">
          <label htmlFor={`${idBase}-annee`}>{t.annee}</label>
          <Input
            ref={anneeRef}
            id={`${idBase}-annee`}
            className={FOCUS}
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="bday-year"
            enterKeyHint="go"
            maxLength={4}
            placeholder={t.anneePh}
            value={annee}
            aria-invalid={erreur || undefined}
            aria-describedby={erreur ? `${idBase}-annee-err` : undefined}
            onChange={(e) => {
              setAnnee(e.target.value.replace(/\D/g, "").slice(0, 4));
              setErreur(false);
            }}
          />
        </div>
      </div>
      {erreur ? (
        <p className="comparer-err" id={`${idBase}-annee-err`} role="alert">{t.anneeErr}</p>
      ) : null}
      <Button className="mt-3 w-full" type="submit">
        {t.voir}
        <svg viewBox="0 0 18 18" aria-hidden="true">
          <path d="M3 9h11M10 4.5L14.5 9 10 13.5" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      </Button>
      <p className="comparer-defaut">{t.defaut}</p>
    </form>
  );
}
