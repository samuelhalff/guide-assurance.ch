"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useReportWebVitals } from "next/web-vitals";
import { CONSENTEMENT_REQUIS, GTM_ID, MESURE_ACTIVE, demarrerPostHog, ecrireChoix, lireChoix, memoriserAttribution, memoriserUtm, persistantNavigateur, versGA } from "@/lib/analytics";
import { utmDepuis } from "@/lib/mesure-regles";
import { chargerApresAffichage } from "@/lib/charge-differee";
import { Button } from "@/components/ui/button";

/* Une seule règle partout : sans choix, tout est actif ; seul « Refuser » l'arrête. */
const TXT = {
  fr: {
    texte: "Sans choix de votre part, la mesure d’audience est active et certaines visites sont enregistrées. Ce que vous saisissez ne l’est jamais.",
    oui: "Fermer",
    non: "Refuser",
    lien: "Notre politique de mesure",
    href: "/confidentialite/#mesure",
    region: "Cookies",
  },
  en: {
    texte: "Unless you choose otherwise, analytics cookies are on and some visits are recorded. What you type never is.",
    oui: "Close",
    non: "Decline",
    lien: "Our analytics policy",
    href: "/en/privacy/#measurement",
    region: "Cookies",
  },
} as const;

/* Démarre PostHog et affiche le bandeau tant qu'aucun choix n'est enregistré. Les états Google par défaut
   (par région) et GTM sont posés par le script du <head> (amorceGTM). Les deux boutons ont le même poids. */
export function Mesure({ locale = "fr", rouvrir: rouvertAuMontage = false }: { locale?: "fr" | "en"; rouvrir?: boolean }) {
  /* rouvrir : le visiteur a appuyé sur « Cookies » avant l'arrivée de ce code. */
  const [visible, setVisible] = useState(rouvertAuMontage);
  useEffect(() => {
    if (!MESURE_ACTIVE) return;
    /* Attribution au premier contact (sessionStorage, sauf refus), avant tout événement. */
    memoriserAttribution();
    /* PostHog (environ 220 Ko, une tâche d'une centaine de ms sur un téléphone) démarre au premier geste du visiteur
       (appui, touche, défilement) ou 5 s après l'arrivée de ce module, lui-même chargé après l'affichage : sa
       compilation ne tombe plus dans la fenêtre de chargement mesurée par Lighthouse (TBT). Les événements antérieurs
       attendent dans la file ; au départ de la page, ils passent à la suivante. */
    const sansPostHog = chargerApresAffichage(() => void demarrerPostHog(persistantNavigateur()), { interaction: true, delaiMax: 5000 });
    if (CONSENTEMENT_REQUIS && lireChoix() === null) setVisible(true);
    const rouvrir = () => setVisible(true);
    window.addEventListener("mesure:rouvrir", rouvrir);
    return () => {
      sansPostHog();
      window.removeEventListener("mesure:rouvrir", rouvrir);
    };
  }, []);
  useMesureGA();
  if (!visible) return null;
  const t = TXT[locale];
  const choisir = (c: "oui" | "non") => {
    ecrireChoix(c);
    void demarrerPostHog(c === "oui");
    setVisible(false);
  };
  return (
    <div className="consentement" role="region" aria-label={t.region}>
      <p>
        {t.texte} <a href={t.href}>{t.lien}</a>
      </p>
      <div className="consentement-actions">
        <Button variant="outline" size="bandeau" data-refus-google="" onClick={() => choisir("non")}>{t.non}</Button>
        <Button variant="outline" size="bandeau" onClick={() => choisir("oui")}>{t.oui}</Button>
      </div>
    </div>
  );
}

const PALIERS = [25, 50, 75, 90];

/* Fonction stable (hors composant) : useReportWebVitals se réabonne, et renvoie la dernière valeur, à chaque nouvelle fonction. */
type Vital = { name: string; value: number; delta: number; id: string; rating?: string };
function envoyerVital(m: Vital) {
  if (m.name !== "LCP" && m.name !== "INP" && m.name !== "CLS") return;
  const v = m.name === "CLS" ? m.value * 1000 : m.value;
  versGA(m.name, { value: Math.round(v), metric_id: m.id, metric_value: Number(m.value.toFixed(m.name === "CLS" ? 4 : 0)), metric_delta: Math.round(m.name === "CLS" ? m.delta * 1000 : m.delta), metric_rating: m.rating ?? "", non_interaction: true });
}

/* Événements GA4 posés par écouteurs délégués, sans toucher aux pages : profondeur de lecture, UTM de la session, Core
   Web Vitals. Liens sortants, téléchargements, FAQ et copie de code : écouteurs posés dès l'hydratation par
   mesure-differee.tsx. Aucune valeur saisie : seulement des adresses de liens du site, des positions et des index. */
function useMesureGA() {
  const chemin = usePathname();
  useReportWebVitals(envoyerVital);
  useEffect(() => {
    if (!GTM_ID) return;
    memoriserUtm(utmDepuis(window.location.search));
  }, []);
  /* Profondeur de lecture, remise à zéro à chaque page. */
  useEffect(() => {
    if (!GTM_ID) return;
    const vus = new Set<number>();
    let attente = false;
    const mesurer = () => {
      attente = false;
      const h = document.documentElement.scrollHeight;
      if (h <= window.innerHeight * 1.1) return;
      const pc = ((window.scrollY + window.innerHeight) / h) * 100;
      for (const p of PALIERS) if (pc >= p && !vus.has(p)) {
        vus.add(p);
        versGA("scroll", { percent_scrolled: p });
      }
    };
    const surDefilement = () => {
      if (!attente) {
        attente = true;
        requestAnimationFrame(mesurer);
      }
    };
    window.addEventListener("scroll", surDefilement, { passive: true });
    return () => window.removeEventListener("scroll", surDefilement);
  }, [chemin]);
}
