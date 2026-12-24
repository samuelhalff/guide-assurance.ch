/* Chargeur des tests qui lisent du code écrit pour Next (alias « @/ » et « @shared/ », imports sans extension, comme
   shared/demande/schema.ts). Usage : node --import ./tests/support/resolution.mjs tests/x.test.mts */
import { register } from "node:module";
register("./resolution-hooks.mjs", import.meta.url);
