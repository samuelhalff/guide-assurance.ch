"use client";
import "@/app/styles/assistant.css";
import { useEffect, useRef, useState } from "react";
import { suivre } from "@/lib/analytics";
import type { Assistant } from "./assistant";

/* Seul le bouton est nécessaire avant l’ouverture. Le panneau conserve la conversation après fermeture. */
export function AssistantDiffere({ locale = "fr" }: { locale?: "fr" | "en" }) {
  const [Panneau, setPanneau] = useState<typeof Assistant | null>(null);
  const [boutonVisible, setBoutonVisible] = useState(false);
  const [ouvert, setOuvert] = useState(false);
  const [erreur, setErreur] = useState(false);
  const bouton = useRef<HTMLButtonElement>(null);
  const libelle = locale === "fr" ? "Une question ?" : "A question?";

  /* Ordinateur (900 px et plus) : le bouton est visible dès l'arrivée, Sam le veut sans défilement (23.11.2026).
     Mobile : il apparaît après 60 % du premier écran, ou tout de suite sur une page courte, pour ne pas couvrir le haut de page. */
  useEffect(() => {
    const placer = () => {
      const large = window.matchMedia("(min-width: 900px)").matches;
      const court = document.documentElement.scrollHeight <= window.innerHeight * 1.4;
      setBoutonVisible(large || court || window.scrollY > window.innerHeight * 0.6);
    };
    placer();
    window.addEventListener("scroll", placer, { passive: true });
    window.addEventListener("resize", placer);
    return () => {
      window.removeEventListener("scroll", placer);
      window.removeEventListener("resize", placer);
    };
  }, []);

  useEffect(() => {
    if (window.location.hash === "#assistant") setOuvert(true);
  }, []);

  useEffect(() => {
    if (!ouvert || Panneau) return;
    let actif = true;
    import("./assistant").then(
      (m) => { if (actif) setPanneau(() => m.Assistant); },
      () => {
        if (!actif) return;
        setOuvert(false);
        setErreur(true);
      },
    );
    return () => { actif = false; };
  }, [ouvert, Panneau]);

  useEffect(() => {
    if (ouvert && Panneau) suivre("assistant_ouvert");
  }, [ouvert, Panneau]);

  const visible = boutonVisible || ouvert || erreur;
  return (
    <>
      <button
        type="button"
        ref={bouton}
        className="assistant-bouton"
        data-visible={(visible && !(ouvert && Panneau)) || undefined}
        hidden={!visible}
        aria-label={libelle.replace(/\s+/g, " ") + (locale === "fr" ? " Ouvrir l’assistant" : " Open the assistant")}
        aria-haspopup="dialog"
        aria-expanded={ouvert && !!Panneau}
        aria-busy={ouvert && !Panneau}
        onClick={() => { setErreur(false); setOuvert(true); }}
      >
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 4v-4h0A1.5 1.5 0 0 1 4 14.5z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M8.5 9h7M8.5 12h4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <span className="assistant-bouton-lib">{libelle}</span>
      </button>
      {erreur ? <p role="alert" className="assistant-erreur">
        {locale === "fr" ? "Assistant indisponible. Réessayez." : "Assistant unavailable. Please try again."}
      </p> : null}
      {Panneau ? <Panneau locale={locale} ouvert={ouvert} onOuvert={setOuvert} retour={bouton} /> : null}
    </>
  );
}
