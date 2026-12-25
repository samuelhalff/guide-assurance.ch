/* Module sans alias « @/ » : importé par lib/content/pages.ts et lib/actualites-core.ts (tests Node compris). */

/* Tableaux du contenu de trois colonnes ou plus : sur mobile, chaque ligne s'empile (guide.css, .tableau-empile) et chaque
   cellule affiche l'en-tête de sa colonne (data-label), pour que toutes les valeurs restent visibles sans défilement
   horizontal. Le balisage reste un vrai tableau (th d'en-tête, ordre des cellules inchangé). */
const texteBrut = (h: string) => h.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const attribut = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
export function empilerTableaux(html: string): string {
  return html.replace(/<table>([\s\S]*?)<\/table>/g, (tout, dedans: string) => {
    const entetes = [...(/<thead>([\s\S]*?)<\/thead>/.exec(dedans)?.[1] ?? "").matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map((m) => texteBrut(m[1]));
    if (entetes.length < 3) return tout;
    const corps = dedans.replace(/<tbody>([\s\S]*?)<\/tbody>/, (_, b: string) =>
      `<tbody>${b.replace(/<tr>([\s\S]*?)<\/tr>/g, (_l, ligne: string) => {
        let i = 0;
        return `<tr>${ligne.replace(/<td\b/g, () => `<td data-label="${attribut(entetes[i++] ?? "")}"`)}</tr>`;
      })}</tbody>`);
    return `<table class="tableau-empile">${corps}</table>`;
  });
}
