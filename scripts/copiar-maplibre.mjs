// MapLibre 6 carga su worker (el proceso que arma los tiles) desde un archivo aparte. Al empaquetar,
// Next lo cambia de lugar, así que se sirve desde public/maplibre y se indica con setWorkerUrl.
// Corre en cada `npm install` (postinstall), también en Vercel.
import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("public/maplibre", { recursive: true });
for (const f of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"]) copyFileSync(`node_modules/maplibre-gl/dist/${f}`, `public/maplibre/${f}`);
console.log("MapLibre: worker copiado a public/maplibre");
