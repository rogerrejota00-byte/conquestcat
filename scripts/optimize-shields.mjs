#!/usr/bin/env node
/**
 * Recorta, encuadra y optimiza los escudos, y genera el manifiesto de los que existen.
 *
 *   escudos_src/<codi INE>.png            →  public/escudos/<codi>.webp
 *   escudos_comarcas_src/<Comarca>.png    →  public/escudos_comarcas/<Comarca>.webp
 *   (+)                                   →  src/escudos-disponibles.ts
 *
 * Quita el margen transparente y coloca cada escudo en un lienzo cuadrado de SIZE px,
 * centrado en horizontal y apoyado abajo. WebP calidad 88.
 * Incremental: usa --force para rehacer todo (necesario si cambias el recorte).
 *
 * Uso:  npm i -D sharp  &&  node scripts/optimize-shields.mjs [--force] [--size=320] [--quality=88]
 */
import { readdir, mkdir, stat, writeFile, rm, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { cpus } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) ?? `=${d}`).split("=")[1];
const FORCE = process.argv.includes("--force");
const SIZE = +arg("size", 320);
const QUALITY = +arg("quality", 88);

const JOBS = [
  { src: "escudos_src", out: "public/escudos", key: "ESCUDOS_MUNI", label: "municipios" },
  { src: "escudos_comarcas_src", out: "public/escudos_comarcas", key: "ESCUDOS_COMARCA", label: "comarcas" },
];
const policy = JSON.parse(await readFile(path.join(ROOT, "scripts/escudos-fallbacks.json"), "utf8"));
const ORPHAN = new Set([
  ...policy.orphanSources.municipalCodes,
  ...policy.orphanSources.comarcalNames,
]);
const EXT = /\.(png|jpe?g|webp|gif|tiff?)$/i;
// NFC: en macOS los nombres de archivo salen en NFD; la app busca por nombre en NFC.
const nfc = s => s.normalize("NFC");
const mb = n => (n / 1048576).toFixed(1) + " MB";

async function pool(items, fn, n = Math.max(2, cpus().length)) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) await fn(items[i++]); }));
}

// Recorta al primer píxel visible (alfa > 20)
async function recortado(from) {
  const { data, info } = await sharp(from, { limitInputPixels: false })
    .rotate().toColourspace("srgb").ensureAlpha()
    .raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * channels + 3] > 20) {
        x0 = Math.min(x0, x); x1 = Math.max(x1, x);
        y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
    }
  }
  if (x1 < 0) throw new Error("imagen vacía");
  return sharp(data, { raw: { width, height, channels }, limitInputPixels: false })
    .extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 });
}

async function run(job) {
  const srcDir = path.join(ROOT, job.src), outDir = path.join(ROOT, job.out);
  if (!existsSync(srcDir)) { console.warn(`⚠ no existe ${job.src}/ — se omite`); return { ...job, names: [], inB: 0, outB: 0, done: 0, skipped: 0, failed: 0, removed: 0 }; }
  await mkdir(outDir, { recursive: true });
  const allFiles = (await readdir(srcDir)).filter(f => EXT.test(f)).sort();
  const orphanFiles = allFiles.filter(f => ORPHAN.has(nfc(f.replace(EXT, ""))));
  const files = allFiles.filter(f => !ORPHAN.has(nfc(f.replace(EXT, ""))));
  const names = new Set();
  let inB = 0, outB = 0, done = 0, skipped = 0, failed = 0, removed = 0;

  await pool(files, async f => {
    const name = nfc(f.replace(EXT, ""));
    const from = path.join(srcDir, f), to = path.join(outDir, name + ".webp");
    try {
      const st = await stat(from);
      inB += st.size;
      if (!FORCE && existsSync(to) && (await stat(to)).mtimeMs >= st.mtimeMs) {
        skipped++; outB += (await stat(to)).size; names.add(name); return;
      }
      await (await recortado(from))
        .resize(SIZE, SIZE, {
          fit: "contain",
          position: "bottom",
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .webp({ quality: QUALITY, alphaQuality: 100, effort: 5 })
        .toFile(to);
      outB += (await stat(to)).size; done++; names.add(name);
    } catch (e) {
      failed++; names.add(name); console.error(`✗ ${job.src}/${f}: ${e.message}`);
    }
  });

  // elimina WebP huérfanos (el original ya no existe)
  for (const f of await readdir(outDir)) {
    if (f.endsWith(".webp") && !names.has(nfc(f.slice(0, -5)))) { await rm(path.join(outDir, f)); removed++; }
  }
  // el manifiesto solo incluye los WebP que existen de verdad
  for (const n of names) if (!existsSync(path.join(outDir, n + ".webp"))) names.delete(n);
  console.log(`${job.label}: ${files.length} originales · ${orphanFiles.length} huérfanas excluidas · ${done} generados · ${skipped} al día · ${failed} fallos · ${mb(inB)} → ${mb(outB)}`);
  return { ...job, names: [...names].sort(), inB, outB, done, skipped, failed, removed };
}

const results = [];
for (const j of JOBS) results.push(await run(j));

const manifest =
`// AUTO-GENERADO por scripts/optimize-shields.mjs — no editar a mano.
// Escudos que existen en public/escudos/ (por codi INE) y public/escudos_comarcas/ (por nombre, NFC).
// emblemUrl() lo consulta: si no está aquí, usa el escudo genérico sin pedir nada a la red.
${results.map(r => `export const ${r.key}: ReadonlySet<string> = new Set<string>(${JSON.stringify(r.names)});`).join("\n")}
`;
await writeFile(path.join(ROOT, "src/escudos-disponibles.ts"), manifest);
const tin = results.reduce((a, r) => a + r.inB, 0), tout = results.reduce((a, r) => a + r.outB, 0);
console.log(`TOTAL ${mb(tin)} → ${mb(tout)} · manifiesto: src/escudos-disponibles.ts`);
const changed = results.some(r => r.done > 0 || r.removed > 0);
const failed = results.some(r => r.failed > 0);
if (changed && !failed) {
  const versionFile = path.join(ROOT, "scripts/escudos-cache-version.txt");
  const current = Number.parseInt(await readFile(versionFile, "utf8").catch(() => "2"), 10) || 2;
  const next = current + 1;
  await writeFile(versionFile, String(next));
  console.log(`Caché de escudos: escudos-v${next}`);
} else if (failed) {
  console.log("Fallos detectados; no se incrementa la caché de escudos.");
} else {
  console.log("Sin cambios; no se incrementa la caché de escudos.");
}
