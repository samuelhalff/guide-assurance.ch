import type { ReactNode } from "react";
import { FaqListe } from "@/components/site/faq-liste";

/* Questions fréquentes d'une page outil : accordéon commun (FaqListe), question en H2, réponse en un ou plusieurs
   paragraphes, ligne de sources facultative. Le même tableau alimente le JSON-LD FAQPage (faqOutilLd), donc le texte est identique. */
export type FaqOutil = { q: string; a: string[]; src?: ReactNode };

export const faqOutilLd = (faq: FaqOutil[]) => faq.map((f) => ({ q: f.q, a: f.a.join(" ") }));

export function FaqSections({ faq }: { faq: FaqOutil[] }) {
  return <FaqListe faq={faq} niveau={2} />;
}
