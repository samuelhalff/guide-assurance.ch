"use client";
import { Fragment, useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { LogoSilhouette } from "@/components/site/logo";
import { Turnstile } from "@/components/demande/turnstile";
import { CaptureRappel } from "@/components/demande/capture-rappel";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { suivre } from "@/lib/analytics";
import { DEMANDE, RAPPEL, ecrirePreremplissage, lienDemande, rappelSousCondition } from "@/lib/demande";
import { PORTE_RAPPEL } from "@shared/demande/portes-cles";
import {
  TEXTE_ASSISTANT,
  ErreurAssistant,
  blocs,
  captureAOuvrir,
  demander,
  ecrireFil,
  lireFil,
  pucesOffre,
  sujetRappel,
  sujetCaptureAffiche,
  type Inline,
  type Message,
  type Offre,
} from "@/lib/assistant";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
const MAX = 600;
const MARQUE_OFFRE = "\n[[rappel]]";

/* Assistant conversationnel (docs/agent-spec.md, decisions.md §8 ter).
   La conversation reste dans l’onglet. Le serveur ne l’enregistre pas. */
export function Assistant({ locale, ouvert, onOuvert, retour }: {
  locale: "fr" | "en";
  ouvert: boolean;
  onOuvert: (o: boolean) => void;
  retour: RefObject<HTMLButtonElement | null>;
}) {
  const t = TEXTE_ASSISTANT[locale];
  /* Monté côté client à la première ouverture. Lire avant la première sauvegarde, y compris en mode strict. */
  const [initial] = useState(lireFil);
  const [messages, setMessages] = useState<Message[]>(() => initial.messages.filter((m) => m.content || m.erreur));
  const [session, setSession] = useState(initial.session);
  const [saisie, setSaisie] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [verification, setVerification] = useState<"attente" | "prete" | null>(null);
  const jeton = useRef<string | null>(null);
  const resetTurnstile = useRef<(() => void) | null>(null);
  const fil = useRef<HTMLDivElement>(null);
  const champ = useRef<HTMLTextAreaElement>(null);
  /* Blocs envoyés depuis l'ouverture du panneau : ils gardent leur message de succès (sinon, une ligne courte). */
  const [envoyesIci, setEnvoyesIci] = useState<number[]>([]);

  useEffect(() => {
    if (!enCours) ecrireFil({ messages, session });
  }, [messages, session, enCours]);

  useEffect(() => {
    const el = fil.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, ouvert]);

  const surJeton = useCallback((v: string | null) => {
    jeton.current = v;
    setVerification((etat) => v && etat === "attente" ? "prete" : !v && etat === "prete" ? "attente" : etat);
  }, []);

  /* Premier message : attend le jeton Turnstile (10 s au plus). */
  const attendreJeton = async () => {
    if (!SITE_KEY) return undefined;
    for (let i = 0; i < 50 && !jeton.current; i++) await new Promise((r) => setTimeout(r, 200));
    return jeton.current ?? undefined;
  };

  const majDernier = (f: (m: Message) => Message) =>
    setMessages((ms) => {
      const copie = ms.slice();
      copie[copie.length - 1] = f(copie[copie.length - 1]);
      return copie;
    });

  const envoyer = async (texte: string) => {
    const q = texte.trim();
    if (!q || enCours) return;
    if (q.length > MAX) {
      setMessages((ms) => [...ms, { role: "assistant", content: t.erreurs.long, erreur: true }]);
      return;
    }
    /* Tant que le contrôle n'est pas terminé, ne pas envoyer ni effacer la question. */
    if (SITE_KEY && !session && !jeton.current) {
      setSaisie(q);
      setVerification("attente");
      return;
    }
    setVerification(null);
    const historique = [...messages.filter((m) => !m.erreur && m.content), { role: "user" as const, content: q }]
      .map((m) => ({ role: m.role, content: (m.content + (m.offre ? MARQUE_OFFRE : "")).slice(0, 4000) }))
      .slice(-40);
    setMessages((ms) => [...ms, { role: "user", content: q }, { role: "assistant", content: "" }]);
    setSaisie("");
    setEnCours(true);
    let sess = session;
    let reponseComplete = false;
    let requetePartie = false;
    const essai = async (deuxieme: boolean): Promise<void> => {
      try {
        const turnstileToken = sess ? undefined : await attendreJeton();
        if (SITE_KEY && !sess && !turnstileToken) throw new ErreurAssistant("turnstile_pending", 0);
        if (!sess && turnstileToken) {
          /* Jeton à usage unique ; ne jamais reset un défi encore en cours (sans jeton). */
          jeton.current = null;
          resetTurnstile.current?.();
        }
        requetePartie = true;
        await demander({ locale, messages: historique, session: sess, turnstileToken }, (e) => {
          if (e.t === "start") {
            sess = e.session;
            setSession(e.session);
          } else if (e.t === "d") majDernier((m) => ({ ...m, content: m.content + e.v }));
          else if (e.t === "replace") majDernier((m) => ({ ...m, content: e.v }));
          else if (e.t === "done") majDernier((m) => ({ ...m, notice: e.notice, offre: e.offer }));

        });
        reponseComplete = true;
      } catch (err) {
        const code = err instanceof ErreurAssistant ? err.code : "reseau";
        if (!deuxieme && (code === "turnstile_required" || code === "turnstile_failed")) {
          sess = undefined;
          setSession(undefined);
          return essai(true);
        }
        const msg =
          code === "session_limit"
            ? t.erreurs.session
            : code === "daily_limit"
              ? t.erreurs.quotidien
              : code === "rate_limited"
                ? t.erreurs.limite
                : code === "disabled"
                  ? t.erreurs.indisponible
                  : code.startsWith("turnstile")
                    ? t.erreurs.verification
                    : code === "incomplete"
                      ? t.erreurs.incomplete
                    : code === "too_large"
                      ? t.erreurs.long
                      : t.erreurs.reseau;
        if (code === "turnstile_pending") {
          setMessages((ms) => ms.slice(0, -2));
          setSaisie((v) => v || q);
          setVerification("attente");
        } else majDernier(() => ({ role: "assistant", content: msg, erreur: true }));
      }
    };
    await essai(false);
    setEnCours(false);
    /* Bloc de demande en ligne, une fois par conversation (2e réponse utile, ou offre de rappel de l'assistant).
       Sujet : code déterministe et affiché (porte de l'offre ou des pages citées) ; aucun message de la conversation ne part. */
    if (reponseComplete) setMessages((ms) => {
      if (!captureAOuvrir(ms)) return ms;
      const copie = ms.slice();
      copie[copie.length - 1] = { ...copie[copie.length - 1], capture: "ouverte", captureSujet: sujetRappel(ms, window.location.pathname) };
      return copie;
    });
    if (requetePartie) suivre("assistant_message", { n: historique.filter((m) => m.role === "user").length });
    /* Sur téléphone, pas de retour au champ : le clavier cacherait la réponse. */
    if (window.matchMedia("(pointer: fine)").matches) requestAnimationFrame(() => champ.current?.focus({ preventScroll: true }));
  };

  const finCapture = (i: number, envoyee: boolean) => {
    if (envoyee) setEnvoyesIci((x) => [...x, i]);
    setMessages((ms) => ms.map((m, k) => (k === i ? { ...m, capture: envoyee ? "envoyee" : "fermee" } : m)));
  };

  const nouvelle = () => {
    setEnvoyesIci([]);
    setMessages([]);
    setSession(undefined);
    setVerification(null);
    ecrireFil({ messages: [] });
    champ.current?.focus();
  };

  /* Formulaire court d'abord (un écran : nom, téléphone, sujet = porte de l'offre, NPA), formulaire complet ensuite. */
  const versDemande = (o: Offre, formulaire: "rappel" | "complet") => {
    if (formulaire === "rappel") ecrirePreremplissage({ besoin: [o.porte], npa: o.npa });
    else ecrirePreremplissage({ porte: o.porte, besoin: o.besoin, npa: o.npa, birthYear: o.birthYear, householdSize: o.householdSize });
    suivre("assistant_vers_demande", { porte: o.porte, formulaire }, true);
    window.location.href = formulaire === "rappel" ? RAPPEL[locale] : lienDemande(locale, o.porte);
  };

  return (
    <DialogPrimitive.Root open={ouvert} onOpenChange={onOuvert}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="assistant-fond" />
        <DialogPrimitive.Popup finalFocus={retour} className="assistant-panneau ph-no-capture" data-ph-mask>
          <header className="assistant-tete">
            <span className="assistant-tuile" aria-hidden="true">
              <LogoSilhouette />
            </span>
            <div className="assistant-titres">
              <DialogPrimitive.Title className="assistant-titre">{t.titre}</DialogPrimitive.Title>
              <p className="assistant-sous-titre">{t.sousTitre}</p>
            </div>
            {messages.length > 0 && (
              <Button type="button" variant="commande" size="commande" onClick={nouvelle} disabled={enCours} aria-label={t.nouvelle} title={t.nouvelle}>
                <svg className="size-5" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Button>
            )}
            <DialogPrimitive.Close className={buttonVariants({ variant: "commande", size: "commande" })} aria-label={t.fermer}>
              <svg className="size-5" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
                <path d="M5 5l10 10M15 5L5 15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </DialogPrimitive.Close>
          </header>

          <div className="assistant-fil" ref={fil} aria-live="polite" aria-busy={enCours}>
            <div className="assistant-msg assistant-msg-a">
              <p>{t.accueil}</p>
            </div>
            {messages.length === 0 && (
              <div className="assistant-exemples">
                <p>{t.exemplesTitre}</p>
                {t.exemples.map((e) => (
                  <Button key={e} type="button" variant="puce" size="puce" onClick={() => void envoyer(e)}>
                    {e}
                  </Button>
                ))}
              </div>
            )}
            {messages.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="assistant-msg assistant-msg-u">
                  {m.content}
                </div>
              ) : (
                <Fragment key={i}>
                  <div className="assistant-msg assistant-msg-a" data-erreur={m.erreur || undefined}>
                    {m.content ? <Rendu md={m.content} /> : <p className="assistant-ecrit">{t.reflexion}</p>}
                    {m.notice && <p className="assistant-mention">{m.notice}</p>}
                  </div>
                  {m.capture === "ouverte" || (m.capture === "envoyee" && envoyesIci.includes(i)) ? (
                    <CaptureRappel
                      locale={locale}
                      idBase={`assistant-capture-${i}`}
                      className="capture-etroit assistant-capture"
                      titre={t.captureTitre}
                      intro={<><p>{t.captureTexte}</p><p><strong>{t.captureSujet}: </strong>{sujetCaptureAffiche(m.captureSujet, locale).label}</p></>}
                      bouton={t.captureBouton}
                      demande={() => ({ porte: PORTE_RAPPEL, besoin: [sujetCaptureAffiche(m.captureSujet, locale).code] })}
                      confirmerResidence={rappelSousCondition(m.captureSujet)}
                      evenements={{ vue: "assistant_offre_vue", envoyee: "assistant_offre_envoyee" }}
                      complet={{ question: t.captureComplet, texte: t.captureCompletLien, href: m.offre ? lienDemande(locale, m.offre.porte) : DEMANDE[locale], onClick: m.offre ? () => ecrirePreremplissage({ porte: m.offre!.porte, besoin: m.offre!.besoin, npa: m.offre!.npa, birthYear: m.offre!.birthYear, householdSize: m.offre!.householdSize }) : undefined }}
                      masquable
                      onFin={(envoyee) => finCapture(i, envoyee)}
                    />
                  ) : m.capture === "envoyee" ? (
                    <p className="assistant-mention assistant-capture-faite">{t.captureEnvoyee}</p>
                  ) : m.offre && (
                    <Card className="assistant-rappel">
                      <CardContent className="grid gap-3">
                        <p className="assistant-rappel-titre">{t.rappelTitre}</p>
                        <ul className="assistant-puces">
                          {pucesOffre(m.offre, locale).map((p) => (
                            <li key={p}>
                              <Badge variant="outline">{p}</Badge>
                            </li>
                          ))}
                        </ul>
                        <p className="assistant-rappel-texte">{t.rappelTexte}</p>
                        <Button type="button" className="w-full" onClick={() => versDemande(m.offre!, "rappel")}>
                          {t.rappelBouton}
                          <svg viewBox="0 0 20 20" aria-hidden="true">
                            <path d="M4 10h11M11 5l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </Button>
                        <p className="assistant-rappel-texte">
                          <a href={lienDemande(locale, m.offre.porte)} onClick={(e) => { e.preventDefault(); versDemande(m.offre!, "complet"); }}>{t.rappelComplet}</a>
                          {t.rappelCompletSuite}
                        </p>
                      </CardContent>
                    </Card>
                  )}
                </Fragment>
              ),
            )}
          </div>

          {SITE_KEY && !session && <Turnstile siteKey={SITE_KEY} locale={locale} action="assistant" onToken={surJeton} resetRef={resetTurnstile} />}

          {verification && <p role="status" className="assistant-mention">{verification === "prete" ? t.erreurs.verificationPrete : t.erreurs.verification}</p>}
          <form
            className="assistant-saisie"
            onSubmit={(e) => {
              e.preventDefault();
              void envoyer(saisie);
            }}
          >
            <label className="sr" htmlFor="assistant-champ">
              {t.champ}
            </label>
            <Textarea
              id="assistant-champ"
              className="max-h-33 min-h-12 flex-1 resize-none px-3.5 py-3 text-base leading-[1.4]"
              ref={champ}
              rows={1}
              maxLength={MAX}
              value={saisie}
              placeholder={t.placeholder}
              enterKeyHint="send"
              onChange={(e) => setSaisie(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void envoyer(saisie);
                }
              }}
            />
            <Button type="submit" size="icon-xl" aria-label={t.envoyer} disabled={enCours || !saisie.trim()}>
              <svg className="size-[22px]" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                <path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Button>
          </form>
          <p className="assistant-pied">
            {t.pied} <a href={t.piedHref}>{t.piedLien}</a>
          </p>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function Morceaux({ v }: { v: Inline[] }) {
  return (
    <>
      {v.map((x, i) =>
        x.k === "t" ? (
          <Fragment key={i}>{x.v}</Fragment>
        ) : x.k === "b" ? (
          <strong key={i}>{x.v}</strong>
        ) : x.ext ? (
          <a key={i} href={x.href} target="_blank" rel="noopener noreferrer">
            {x.v}
          </a>
        ) : (
          <a key={i} href={x.href}>
            {x.v}
          </a>
        ),
      )}
    </>
  );
}

function Rendu({ md }: { md: string }) {
  return (
    <>
      {blocs(md).map((b, i) =>
        b.k === "p" ? (
          <p key={i} className={/^Sources?\s? ?:/.test(b.v[0]?.k === "t" ? b.v[0].v : "") ? "assistant-sources" : undefined}>
            <Morceaux v={b.v} />
          </p>
        ) : b.k === "ul" ? (
          <ul key={i}>
            {b.v.map((li, j) => (
              <li key={j}>
                <Morceaux v={li} />
              </li>
            ))}
          </ul>
        ) : (
          <ol key={i}>
            {b.v.map((li, j) => (
              <li key={j}>
                <Morceaux v={li} />
              </li>
            ))}
          </ol>
        ),
      )}
    </>
  );
}
