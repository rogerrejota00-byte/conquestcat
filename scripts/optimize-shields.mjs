#!/usr/bin/env node
/**
 * Optimiza los escudos originales y genera el manifiesto de los que existen.
 *
 *   escudos_src/<codi INE>.png            →  public/escudos/<codi>.webp
 *   escudos_comarcas_src/<Comarca>.png    →  public/escudos_comarcas/<Comarca>.webp
 *   (+)                                   →  src/escudos-disponibles.ts
 *
 * Lado mayor ≤ 320 px (sin ampliar), transparencia conservada, WebP calidad 88.
 * Incremental: se salta lo que ya está generado y es más nuevo que el original (usa --force para rehacer todo).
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
      await sharp(from, { limitInputPixels: false })
        .rotate()                                           // respeta EXIF
        .resize(SIZE, SIZE, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: QUALITY, alphaQuality: 100, effort: 5 })
        .toFile(to);
      outB += (await stat(to)).size; done++; names.add(name);
    } catch (e) {
      failed++; console.error(`✗ ${job.src}/${f}: ${e.message}`);
    }
  });

  // elimina WebP huérfanos (el original ya no existe)
  for (const f of await readdir(outDir)) {
    if (f.endsWith(".webp") && !names.has(nfc(f.slice(0, -5)))) { await rm(path.join(outDir, f)); removed++; }
  }
  console.log(`${job.label}: ${files.length} originales · ${orphanFiles.length} huérfanas excluidas · ${done} generados · ${skipped} al día · ${failed} fallos · ${mb(inB)} → ${mb(outB)}`);
  return { ...job, names: [...names].sort(), inB, outB, done, skipped, failed, removed, skippedOrphans: orphanFiles.length };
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
