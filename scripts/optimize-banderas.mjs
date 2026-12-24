// banderas_src/08.svg|png|jpg  ->  public/banderas/08.webp (600 px de ancho)
import { mkdirSync, readdirSync, statSync } from "node:fs";
import sharp from "sharp";

mkdirSync("public/banderas", { recursive: true });
for (const f of readdirSync("banderas_src")) {
  const m = /^(\d\d)\.(svg|png|jpe?g|webp)$/i.exec(f);
  if (!m) { console.warn(`Ignorada (nombre no válido): ${f}`); continue; }
  const out = `public/banderas/${m[1]}.webp`;
  try {
    await sharp(`banderas_src/${f}`, { limitInputPixels: false })
      .resize({ width: 600 }).webp({ quality: 85 }).toFile(out);
    console.log(`${f} -> ${out} (${Math.round(statSync(out).size / 1024)} KB)`);
  } catch (e) { console.error(`Error en ${f}: ${e.message}`); process.exitCode = 1; }
}
