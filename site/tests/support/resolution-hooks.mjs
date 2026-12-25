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

/* Composants .tsx (tests/composants.test.mts) : transpilés par TypeScript (JSX automatique de React), sans autre outil. */
export async function load(url, context, next) {
  if (url.startsWith("file:") && url.endsWith(".tsx")) {
    const ts = (await import("typescript")).default;
    const { readFileSync } = await import("node:fs");
    const source = readFileSync(fileURLToPath(url), "utf8");
    const out = ts.transpileModule(source, {
      fileName: fileURLToPath(url),
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    });
    return { format: "module", source: out.outputText, shortCircuit: true };
  }
  /* Données JSON importées sans attribut par le code écrit pour Next. */
  if (url.startsWith("file:") && url.endsWith(".json") && !context.importAttributes?.type) return next(url, { ...context, importAttributes: { ...context.importAttributes, type: "json" } });
  return next(url, context);
}
