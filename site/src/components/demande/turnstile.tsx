"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/* Widget Cloudflare Turnstile, rendu seulement si NEXT_PUBLIC_TURNSTILE_SITE_KEY existe (voir le formulaire).
   Action « demande » par défaut, « assistant » pour l'assistant (contrôlée par leads), mode géré : visible seulement si une interaction est nécessaire. */
type API = {
  render: (el: HTMLElement, o: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: API;
  }
}

const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let chargement: Promise<API> | null = null;

/* Une erreur réseau, un script incomplet ou un chargement bloqué ne doit pas rendre le formulaire inutilisable.
   Les widgets simultanés partagent une seule tentative ; une tentative rejetée peut être relancée explicitement. */
export function chargerTurnstile(): Promise<API> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  chargement ??= new Promise<API>((ok, ko) => {
    const s = document.createElement("script");
    s.src = SRC;
    s.async = true;
    const echouer = () => {
      clearTimeout(delai);
      s.onload = s.onerror = null;
      s.remove();
      ko(new Error("turnstile"));
    };
    const delai = setTimeout(echouer, 15000);
    s.onload = () => {
      if (!window.turnstile) return echouer();
      clearTimeout(delai);
      s.onload = s.onerror = null;
      ok(window.turnstile);
    };
    s.onerror = echouer;
    document.head.appendChild(s);
  }).catch((e) => {
    chargement = null;
    throw e;
  });
  return chargement;
}

export function Turnstile({
  siteKey,
  locale,
  onToken,
  resetRef,
  action = "demande",
}: {
  action?: string;
  siteKey: string;
  locale: "fr" | "en";
  onToken: (t: string | null) => void;
  resetRef: React.RefObject<(() => void) | null>;
}) {
  const el = useRef<HTMLDivElement>(null);
  const [tentative, setTentative] = useState(0);
  const [etat, setEtat] = useState<"normal" | "echec" | "relance">("normal");
  useEffect(() => {
    let id: string | null = null;
    let api: API | null = null;
    let fini = false;
    const invalider = () => { if (!fini) onToken(null); };
    const echouer = () => {
      if (fini) return;
      invalider();
      setEtat("echec");
    };
    onToken(null);
    chargerTurnstile()
      .then((a) => {
        if (fini || !el.current) return;
        api = a;
        setEtat("normal");
        id = a.render(el.current, {
          sitekey: siteKey,
          action,
          appearance: "interaction-only",
          language: locale,
          callback: (t: string) => {
            if (fini) return;
            setEtat("normal");
            onToken(t);
          },
          "expired-callback": invalider,
          "error-callback": echouer,
          "unsupported-callback": echouer,
        });
        resetRef.current = () => {
          invalider();
          if (id !== null) a.reset(id);
        };
      })
      .catch(echouer);
    return () => {
      fini = true;
      onToken(null);
      if (api && id !== null) api.remove(id);
      resetRef.current = null;
    };
  }, [siteKey, locale, onToken, resetRef, action, tentative]);
  return (
    <>
      <div ref={el} className="turnstile" />
      <div role="status" className="turnstile">
        {etat === "echec"
          ? (locale === "fr" ? "La vérification anti-robot n’a pas abouti. Vos saisies sont conservées." : "The anti-robot check did not succeed. Your answers are still here.")
          : etat === "relance"
            ? (locale === "fr" ? "Vérification en cours…" : "Checking…")
            : null}
      </div>
      {etat !== "normal" ? (
        <Button type="button" variant="texte" aria-disabled={etat === "relance"} onClick={() => {
          if (etat === "relance") return;
          setEtat("relance");
          setTentative((n) => n + 1);
        }}>{locale === "fr" ? "Relancer la vérification" : "Retry the check"}</Button>
      ) : null}
    </>
  );
}
