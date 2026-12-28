"use client";
import { forwardRef, useEffect } from "react";
import { CaptureRappel, type CaptureRappelHandle } from "@/components/demande/capture-rappel";
import { ecrirePreremplissage, lienDemande } from "@/lib/demande";
import { demandeComparateur, type ProfilComparateur } from "@/lib/demande-comparateur";
import { listeChampsProfil } from "@/lib/champs-transmis";
import { npaValide, profilsTransmissibles } from "@/lib/demande-envoi";

/* Bloc « Recevoir des offres pour ce profil », sous le résumé du comparateur de primes.
   Le résultat reste entièrement visible sans rien donner : ce bloc est une option, jamais une condition.
   Porte « sante » : le profil saisi dans le comparateur part avec la demande (demandeComparateur : « J’habite en Suisse »
   coché par le visiteur, obligatoire, NPA, années,
   franchises, accident, taille du foyer ; liste annoncée par champs-transmis.ts). Promesse tirée des données (écart réel entre la prime la plus haute et la plus basse), sans
   conseil ni classement. */

type Locale = "fr" | "en";
const NNBSP = " ";

const T = {
  fr: {
    titre: "Recevoir des offres pour ce profil",
    ecart: (x: string) => `Pour ce profil, la prime la plus haute dépasse la plus basse de ${x} par an, redistribution déduite.`,
    suite: "Laissez votre nom et votre numéro. Un conseiller d’un courtier partenaire vous rappelle au sujet d’offres correspondant à ces données.",
    envoyer: "Recevoir des offres",
    merciPlus: "Il reçoit les données indiquées avant l’envoi. Vous pourrez préciser le modèle souhaité lors du rappel.",
    transmis: (l: string) => `Avec votre nom et votre numéro, la demande transmet ${l}. Le filtre de modèle et votre caisse actuelle ne sont pas transmis.`,
    exclus: (annees: string) => `Une personne née en ${annees} ne peut pas encore figurer dans une demande : elle n’est pas transmise, vous pourrez la mentionner au conseiller.`,
    aucun: "Ce profil ne contient que des personnes pas encore nées : une demande ne peut pas encore être faite pour elles.",
    complet: `Vous préférez tout décrire vous-même${NNBSP}?`,
    completLien: "Remplir la demande complète",
    npaFormat: "Entrez le NPA de votre domicile, à 4 chiffres.",
    npaRegion: "Ce NPA n’est pas dans la région de prime du calcul. Corrigez le lieu dans le comparateur, ou ce NPA.",
  },
  en: {
    titre: "Get offers for this profile",
    ecart: (x: string) => `For this profile, the highest premium is ${x} a year above the lowest, after the redistribution.`,
    suite: "Leave your name and number. An adviser from a partner broker will call you back about offers matching those details.",
    envoyer: "Get offers",
    merciPlus: "They receive the details listed before submission. You can specify your preferred model during the call.",
    transmis: (l: string) => `With your name and number, the request sends ${l}. Your model filter and current insurer are not sent.`,
    exclus: (annees: string) => `A person born in ${annees} cannot be included in a request yet: they are not sent, and you can mention them to the adviser.`,
    aucun: "This profile only contains people not born yet: a request cannot be made for them yet.",
    complet: "Would you rather describe everything yourself?",
    completLien: "Fill in the full request",
    npaFormat: "Enter your home postcode (4 digits).",
    npaRegion: "This postcode is not in the premium region used for the calculation. Correct the place in the comparison, or this postcode.",
  },
} as const;

export type { ProfilComparateur };
export type OffreComparateurHandle = CaptureRappelHandle;

export const OffreComparateur = forwardRef<
  OffreComparateurHandle,
  {
    locale: Locale;
    profil: ProfilComparateur;
    /** Écart annuel entre la prime la plus haute et la plus basse, déjà formaté (null s'il n'y a qu'une offre). */
    ecartAn: string | null;
    onEnvoyee?: () => void;
    /** Formulaire présent (true) ou seulement l'explication (false) : le bouton « Recevoir des offres » de la barre du bas
        n'existe que si le formulaire existe (même calcul : demandeComparateur). */
    onDisponible?: (formulaire: boolean) => void;
    /** Le NPA tapé dans le bloc est-il dans la région de prime du calcul ? */
    npaDansRegion: (npa: string) => boolean;
  }
>(function OffreComparateur({ locale, profil, ecartAn, onEnvoyee, onDisponible, npaDansRegion }, ref) {
  const t = T[locale];
  const { demande, exclus } = demandeComparateur(profil);
  const formulaire = demande !== null;
  useEffect(() => {
    onDisponible?.(formulaire);
    return () => onDisponible?.(false);
  }, [formulaire, onDisponible]);
  const anneesExclues = [...new Set(exclus.map((p) => p.annee))].join(", ");
  if (!demande) return <p className="note-outil offre-comparateur">{t.aucun}</p>;
  const { transmis } = profilsTransmissibles(profil.personnes);
  return (
    <CaptureRappel
      ref={ref}
      locale={locale}
      idBase="offre-comparateur"
      className="offre-comparateur"
      titre={t.titre}
      intro={
        <>
          {ecartAn ? <p className="capture-promesse">{t.ecart(ecartAn)}</p> : null}
          <p>{t.suite}</p>
          <p>{t.transmis(listeChampsProfil(locale))}</p>
          {exclus.length ? <p>{t.exclus(anneesExclues)}</p> : null}
        </>
      }
      bouton={t.envoyer}
      confirmerResidence
      /* NPA demandé dans le bloc, prérempli seulement par un NPA que le visiteur a donné (profil.npa, vide sinon) :
         un NPA déduit d'un nom de commune n'est jamais transmis. */
      npa={{ initial: profil.npa, valider: validationNpa(locale, npaDansRegion) }}
      demande={({ habiteSuisse, npa }) => demandeComparateur({ ...profil, npa }, { habiteSuisse }).demande!}
      merciPlus={t.merciPlus}
      evenements={{ vue: "offre_comparateur_vue", envoyee: "offre_comparateur_envoyee" }}
      complet={{
        question: t.complet,
        texte: t.completLien,
        href: lienDemande(locale, "sante"),
        onClick: () => ecrirePreremplissage({ porte: "sante", besoin: ["lamal"], ...(profil.npa ? { npa: profil.npa } : {}), birthYear: transmis[0].annee, householdSize: Math.min(4, transmis.length) }),
      }}
      onFin={(envoyee) => envoyee && onEnvoyee?.()}
    />
  );
});

/* NPA du domicile tapé dans le bloc : quatre chiffres (contrat) et dans la région de prime du calcul. Testé
   (tests/composants.test.mts). */
export const validationNpa = (locale: Locale, npaDansRegion: (npa: string) => boolean) => (v: string): string | null =>
  !npaValide(v) ? T[locale].npaFormat : !npaDansRegion(v) ? T[locale].npaRegion : null;
