import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const SRC = new URL("../../src/", import.meta.url);
const SHARED = new URL("../../../shared/", import.meta.url);
const avecExtension = (url) => {
  const p = fileURLToPath(url);
  if (existsSync(p) && !p.endsWith("/")) return url;
  for (const ext of [".ts", ".tsx", "/index.ts"]) if (existsSync(p + ext)) return pathToFileURL(p + ext).href;
  return url;
};
export async function resolve(specifier, context, next) {
  if (specifier.startsWith("@shared/")) return next(avecExtension(new URL(specifier.slice(8), SHARED).href), context);
  if (specifier.startsWith("@/")) return next(avecExtension(new URL(specifier.slice(2), SRC).href), context);
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:") && !/\.[cm]?[jt]sx?$|\.json$/.test(specifier))
    return next(avecExtension(new URL(specifier, context.parentURL).href), context);
  return next(specifier, context);
}
