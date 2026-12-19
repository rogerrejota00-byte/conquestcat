#!/usr/bin/env node
/**
 * Actualiza la población (índice [2]) de public/municipis.json con cifras oficiales del INE
 * (Padrón, API Tempus). Solo toca el índice [2]; el resto de campos queda intacto.
 *
 * Uso:
 *   node scripts/update-poblacion-ine.mjs [--dry-run] [--threshold 20]
 *        [--file public/municipis.json] [--operation 22]
 *        [--input datos.csv|datos.json]   # offline: CSV "codi;poblacion" o JSON Tempus
 *
 * Fuente por defecto: https://servicios.ine.es/wstempus/js/ES  (sin autenticación).
 * Las tablas provinciales se descubren por nombre dentro de la operación (--operation),
 * así no dependemos de IDs de tabla fijos.
 */
import { readFile, writeFile, copyFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';

const { values: opt } = parseArgs({
  options: {
    'dry-run': { type: 'boolean', default: false },
    threshold: { type: 'string', default: '20' },
    file: { type: 'string', default: 'public/municipis.json' },
    operation: { type: 'string', default: '22' },
    input: { type: 'string' },
    timeout: { type: 'string', default: '60000' },
    retries: { type: 'string', default: '4' },
  },
});

const API = 'https://servicios.ine.es/wstempus/js/ES';
const BACKUP = opt.file.replace(/^(?:\.[\\/])?public[\\/]/, 'scripts/') + '.bak';
const PROVINCES = { '08': 'Barcelona', '17': 'Girona', '25': 'Lleida', '43': 'Tarragona' };
const IDX_POP = 2, IDX_CODE = 7;
const THRESHOLD = Number(opt.threshold);
const log = (lvl, ...a) => console.error(`[${new Date().toISOString()}] ${lvl}`, ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJSON(url) {
  const tries = Number(opt.retries);
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(Number(opt.timeout)) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      try { return JSON.parse(text); } catch { throw new Error('respuesta no es JSON válido'); }
    } catch (e) {
      log('WARN', `intento ${i}/${tries} falló (${url}): ${e.message}`);
      if (i === tries) throw new Error(`No se pudo obtener ${url}: ${e.message}`);
      await sleep(1000 * 2 ** (i - 1));
    }
  }
}

/** Series Tempus -> Map(codi 5 dígitos -> {pop, year}) */
function parseTempus(series, into) {
  for (const s of series) {
    const meta = s.MetaData ?? [];
    const names = [s.Nombre ?? '', ...meta.map((m) => m.Nombre ?? '')];
    const muni = meta.find((m) => /municipio/i.test(m.Variable?.Nombre ?? '') || /municipio/i.test(m.T3_Variable ?? ''));
    const code = (muni?.Codigo ?? (s.Nombre ?? '').match(/^\s*(\d{5})/)?.[1] ?? '').toString();
    if (!/^\d{5}$/.test(code) || !(code.slice(0, 2) in PROVINCES)) continue;
    // Solo el total: descartar series por sexo / edad / nacionalidad
    const sex = meta.find((m) => /sexo/i.test(m.Variable?.Nombre ?? ''));
    if (sex ? !/^total$/i.test(sex.Nombre) : /\b(hombres|mujeres)\b/i.test(names.join(' '))) continue;
    const last = (s.Data ?? []).filter((d) => d.Valor != null).sort((a, b) => b.Fecha - a.Fecha)[0];
    if (!last || !Number.isFinite(last.Valor)) continue;
    const prev = into.get(code);
    if (!prev || last.Fecha > prev.fecha) into.set(code, { pop: Math.round(last.Valor), year: last.Anyo, fecha: last.Fecha });
  }
}

async function loadFromApi() {
  const tables = await getJSON(`${API}/TABLAS_OPERACION/${opt.operation}`);
  const wanted = Object.values(PROVINCES).map((p) => ({
    p,
    t: tables.filter((t) => new RegExp(`^${p}\\b`, 'i').test(t.Nombre) && /municipio/i.test(t.Nombre) && /sexo/i.test(t.Nombre)),
  }));
  const out = new Map();
  for (const { p, t } of wanted) {
    if (!t.length) { log('ERROR', `Sin tabla para ${p} en la operación ${opt.operation}; usa --operation o --input`); continue; }
    const id = t[0].Id;
    log('INFO', `${p}: tabla ${id} "${t[0].Nombre}"`);
    parseTempus(await getJSON(`${API}/DATOS_TABLA/${id}?nult=1&tip=AM`), out);
  }
  return out;
}

async function loadFromFile(path) {
  const txt = await readFile(path, 'utf8');
  const out = new Map();
  if (path.endsWith('.json')) {
    const j = JSON.parse(txt);
    parseTempus(Array.isArray(j) ? j : j.series ?? [], out);
  } else {
    for (const line of txt.split(/\r?\n/)) {
      const [c, v] = line.split(/[;,\t]/);
      const code = c?.trim().replace(/"/g, '').padStart(5, '0').slice(0, 5);
      const n = Number(v?.trim().replace(/\./g, '').replace(',', '.'));
      if (/^\d{5}$/.test(code) && Number.isFinite(n)) out.set(code, { pop: Math.round(n), year: '?' });
    }
  }
  return out;
}

async function main() {
  const raw = JSON.parse(await readFile(opt.file, 'utf8'));
  if (!Array.isArray(raw.m)) throw new Error('municipis.json: falta el array "m"');
  const ine = opt.input ? await loadFromFile(opt.input) : await loadFromApi();
  if (ine.size < 900) throw new Error(`Solo ${ine.size} municipios del INE para Cataluña (esperados ~947); abortando sin escribir`);
  log('INFO', `INE: ${ine.size} municipios catalanes cargados`);

  let updated = 0, unchanged = 0;
  const missing = [], big = [];
  for (const row of raw.m) {
    const code = String(row[IDX_CODE]);
    const rec = ine.get(code);
    if (!rec) { missing.push(`${code} ${row[0]}`); continue; }
    const old = row[IDX_POP];
    if (old === rec.pop) { unchanged++; continue; }
    const pct = old ? ((rec.pop - old) / old) * 100 : Infinity;
    if (Math.abs(pct) > THRESHOLD) big.push({ name: row[0], code, old, new: rec.pop, pct });
    row[IDX_POP] = rec.pop;
    updated++;
  }
  const known = new Set(raw.m.map((r) => String(r[IDX_CODE])));
  const extra = [...ine.keys()].filter((c) => !known.has(c));
  const years = [...new Set([...ine.values()].map((v) => v.year))].join(', ');

  console.log(`\n== Reporte población INE (año: ${years}) ==`);
  console.log(`Total en juego:      ${raw.m.length}`);
  console.log(`Actualizados:        ${updated}`);
  console.log(`Sin cambios:         ${unchanged}`);
  console.log(`No encontrados:      ${missing.length}${missing.length ? '\n  ' + missing.join('\n  ') : ''}`);
  console.log(`En INE sin juego:    ${extra.length}${extra.length ? ' (' + extra.slice(0, 10).join(', ') + (extra.length > 10 ? '…' : '') + ')' : ''}`);
  console.log(`Cambios > ${THRESHOLD}%:      ${big.length}`);
  for (const b of big.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct)))
    console.log(`  ${b.code} ${b.name}: ${b.old} -> ${b.new} (${b.pct > 0 ? '+' : ''}${b.pct.toFixed(1)}%)`);

  if (opt['dry-run']) return log('INFO', 'dry-run: no se escribe nada');
  const out = JSON.stringify(raw);
  JSON.parse(out); // validación
  await copyFile(opt.file, BACKUP);
  await writeFile(opt.file, out);
  log('INFO', `Escrito ${opt.file} (copia en ${BACKUP})`);
}

main().catch((e) => { log('FATAL', e.message); process.exit(1); });
