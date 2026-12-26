import { complements } from "@/lib/exports-observatoire";
import { abs } from "@/lib/site";
import { chemins, publication, ids, formats, fichier, csv, json, lignes } from "@/lib/observatoire";

export const dynamic = "force-static";
export const dynamicParams = false;
export function generateStaticParams() {
  return [...Object.keys(complements).map(id => ({ fichier: id + ".json" })), ...ids.flatMap(id => formats.map(format => ({ fichier: fichier(id, format) })))];
}

export async function GET(_request: Request, context: { params: Promise<{ fichier: string }> }) {
  const nom = (await context.params).fichier;
  for (const id of ids) {
    if (nom === fichier(id, "csv")) return new Response(csv(lignes[id]), { headers: { "Content-Type": "text/csv; charset=utf-8" } });
    if (nom === fichier(id, "json")) return new Response(json(id), { headers: { "Content-Type": "application/json" } });
  }
  for (const [id, produire] of Object.entries(complements)) {
    if (nom === id + ".json") return Response.json({
      id, version: 1, publication_jeu: publication, url: abs(chemins.fr + "#" + id), auteur: "Guide Assurance", reutilisation: "Citer Guide Assurance et les sources. Droits des sources réservés.", ...produire(),
    });
  }
  return new Response(null, { status: 404 });
}
