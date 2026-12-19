import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const strict = process.argv.includes("--strict");
const read = p => fs.readFileSync(p, "utf8");
const exists = p => fs.existsSync(p);
const listFiles = dir => exists(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isFile()).map(e => e.name) : [];
const parseSet = name => {
  const src = read(path.join(ROOT, "src/escudos-disponibles.ts"));
  const line = src.split("\n").find(l => l.startsWith(`export const ${name}`));
  if (!line) throw new Error(`No encuentro ${name} en src/escudos-disponibles.ts`);
  const open = line.indexOf("[");
  const close = line.lastIndexOf("]");
  if (open < 0 || close < open) throw new Error(`Formato no reconocido en ${name}`);
  return new Set(JSON.parse(line.slice(open, close + 1)));
};
const nfc = s => s.normalize("NFC");
const SRC_EXT = /\.(png|jpe?g|webp|gif|tiff?)$/i;
const PUBLIC_EXT = /\.(png|webp)$/i;
const ANY_IMAGE_EXT = /\.(png|jpe?g|webp|gif|tiff?|svg|bmp|ico)$/i;
const expectedFormat = ext => {
  const e = ext.toLowerCase().replace(".", "");
  if (e === "jpg") return "jpeg";
  if (e === "tif") return "tiff";
  return e;
};
const canonComarca = value => {
  let s = nfc(value).trim();
  if (s === "Aran") s = "Val d'Aran";
  if (s === "Anoia") s = "l'Anoia";
  s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  s = s.replace(/^l'(?=\S)/, "").replace(/^(la|les|els)\s+/, "");
  return s.replace(/\s+/g, " ").trim();
};
const addMap = (map, key, value) => {
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(value);
};
const stringSet = (value, label, errors) => {
  if (!Array.isArray(value)) {
    errors.push(`${label} ha de ser un array`);
    return new Set();
  }
  const set = new Set();
  for (const item of value) {
    if (typeof item !== "string" || !item.trim()) {
      errors.push(`${label} contiene un valor no válido`);
      continue;
    }
    if (set.has(item)) errors.push(`${label} contiene duplicados: ${item}`);
    set.add(item);
  }
  return set;
};

const main = async () => {
  const errors = [];
  const warnings = [];
  const muniManifest = parseSet("ESCUDOS_MUNI");
  const comManifest = parseSet("ESCUDOS_COMARCA");
  const rows = JSON.parse(read(path.join(ROOT, "public/municipis.json"))).m;
  const codes = rows.map(r => r[7]);
  const codeSet = new Set(codes);
  const duplicateCodes = codes.filter((c, i) => codes.indexOf(c) !== i);
  const comarques = [...new Set(rows.map(r => r[1]))].sort();
  const muniWeb = new Set(listFiles(path.join(ROOT, "public/escudos")).filter(f => /\.webp$/i.test(f)).map(f => nfc(f.slice(0, -5))));
  const muniPng = new Set(listFiles(path.join(ROOT, "public/escudos")).filter(f => /\.png$/i.test(f)).map(f => nfc(f.slice(0, -4))));
  const comWeb = new Set(listFiles(path.join(ROOT, "public/escudos_comarcas")).filter(f => /\.webp$/i.test(f)).map(f => nfc(f.replace(/\.webp$/i, ""))));
  const comPng = new Set(listFiles(path.join(ROOT, "public/escudos_comarcas")).filter(f => /\.png$/i.test(f)).map(f => nfc(f.replace(/\.png$/i, ""))));
  const srcMuniFiles = listFiles(path.join(ROOT, "escudos_src")).filter(f => SRC_EXT.test(f));
  const srcComFiles = listFiles(path.join(ROOT, "escudos_comarcas_src")).filter(f => SRC_EXT.test(f));
  const srcMuni = new Map();
  for (const f of srcMuniFiles) {
    const code = nfc(f.replace(SRC_EXT, ""));
    if (srcMuni.has(code)) errors.push(`Varias fuentes para el mismo código municipal: ${code}`);
    else srcMuni.set(code, f);
  }
  const srcCom = new Map();
  for (const f of srcComFiles) {
    const name = nfc(f.replace(SRC_EXT, ""));
    if (srcCom.has(name)) errors.push(`Varias fuentes para la misma comarca: ${name}`);
    else srcCom.set(name, f);
  }
  const policyPath = path.join(ROOT, "scripts/escudos-fallbacks.json");
  let policy;
  try {
    policy = JSON.parse(read(policyPath));
  } catch (e) {
    errors.push(`No puedo leer la política de fallbacks ${path.relative(ROOT, policyPath)}: ${e.message}`);
  }
  if (policy) {
    if (!Number.isInteger(policy.version)) errors.push("La política de fallbacks requiere un version numérica");
    for (const section of ["municipalities", "comarques", "orphanSources"]) {
      if (typeof policy[section]?.reason !== "string" || !policy[section].reason.trim()) errors.push(`La política falta la razón en ${section}`);
    }
    const policyMuni = stringSet(policy.municipalities?.codes, "municipalities.codes", errors);
    const policyCom = stringSet(policy.comarques?.names, "comarques.names", errors);
    const policyOrphanMuni = stringSet(policy.orphanSources?.municipalCodes, "orphanSources.municipalCodes", errors);
    const policyOrphanCom = stringSet(policy.orphanSources?.comarcalNames, "orphanSources.comarcalNames", errors);

    const missingMuni = codes.filter(c => !muniManifest.has(c));
    const extraMuni = [...muniManifest].filter(c => !codeSet.has(c));
    const missingWithAssetMuni = missingMuni.filter(c => srcMuni.has(c) || muniPng.has(c) || muniWeb.has(c));
    const stalePolicyMuni = [...policyMuni].filter(c => codeSet.has(c) && (srcMuni.has(c) || muniPng.has(c) || muniWeb.has(c) || muniManifest.has(c)));
    const unacceptedMissingMuni = missingMuni.filter(c => !policyMuni.has(c));
    const orphanPolicyMuni = [...policyOrphanMuni].filter(c => codeSet.has(c) || muniManifest.has(c) || muniWeb.has(c));
    const orphanNotAllowedMuni = [...srcMuni.keys()].filter(c => !codeSet.has(c) && !policyOrphanMuni.has(c));
    const orphanWebMuni = [...muniWeb].filter(c => !codeSet.has(c));

    for (const c of duplicateCodes) errors.push(`Código municipal duplicado en los datos: ${c}`);
    for (const c of extraMuni) errors.push(`Entrada huérfana en el manifiesto municipal: ${c}`);
    for (const c of missingWithAssetMuni) errors.push(`Código municipal con imagen pero sin manifiesto/WebP: ${c}`);
    for (const c of orphanNotAllowedMuni) errors.push(`Fuente municipal huérfana no permitida: ${c}`);
    for (const c of orphanPolicyMuni) errors.push(`Fuente huérfana permitida pero presente en datos/manifiesto/WebP: ${c}`);
    for (const c of stalePolicyMuni) errors.push(`Política de fallback municipal obsoleta (ya tiene imagen/manifiesto): ${c}`);
    for (const c of policyMuni) if (!codeSet.has(c)) errors.push(`Política de fallback municipal inexistente en los datos: ${c}`);
    for (const c of orphanWebMuni) errors.push(`WebP municipal huérfano en el build: ${c}`);

    for (const c of muniManifest) {
      if (!codeSet.has(c)) continue;
      if (!srcMuni.has(c)) errors.push(`Manifiesto municipal sin fuente: ${c}`);
      if (!muniWeb.has(c)) errors.push(`Manifiesto municipal sin WebP: ${c}`);
    }
    for (const c of codes) {
      const hasManifest = muniManifest.has(c);
      const hasSrc = srcMuni.has(c);
      const hasPng = muniPng.has(c);
      const hasWeb = muniWeb.has(c);
      if (hasWeb && !hasManifest) errors.push(`WebP municipal sin manifiesto: ${c}`);
      if (hasPng && !hasWeb) errors.push(`PNG municipal sin WebP/manifiesto: ${c}`);
      if (hasSrc && !hasManifest) errors.push(`Fuente municipal sin manifiesto: ${c}`);
    }

    const comManifestByCanon = new Map();
    const comWebByCanon = new Map();
    const comPngByCanon = new Map();
    const comSrcByCanon = new Map();
    for (const k of comManifest) addMap(comManifestByCanon, canonComarca(k), k);
    for (const k of comWeb) addMap(comWebByCanon, canonComarca(k), k);
    for (const k of comPng) addMap(comPngByCanon, canonComarca(k), k);
    for (const k of srcCom.keys()) addMap(comSrcByCanon, canonComarca(k), k);
    const comJsonCanon = new Map();
    for (const c of comarques) {
      const b = canonComarca(c);
      if (comJsonCanon.has(b)) errors.push(`Comarca duplicada en los datos: ${c}`);
      comJsonCanon.set(b, c);
    }
    const comMissingWithAsset = [];
    const comUnaccepted = [];
    const comCovered = [];
    for (const [b, c] of comJsonCanon) {
      const mk = comManifestByCanon.get(b) || [];
      const wk = comWebByCanon.get(b) || [];
      const pk = comPngByCanon.get(b) || [];
      const sk = comSrcByCanon.get(b) || [];
      if (mk.length && wk.length) {
        comCovered.push(c);
        continue;
      }
      if (mk.length || wk.length || pk.length || sk.length) comMissingWithAsset.push(c);
      else if (policyCom.has(c)) comCovered.push(c);
      else comUnaccepted.push(c);
    }
    const extraCom = [...comManifest].filter(k => !comJsonCanon.has(canonComarca(k)));
    const orphanPolicyCom = [...policyOrphanCom].filter(k => comJsonCanon.has(canonComarca(k)) || comManifest.has(k) || comWeb.has(k));
    const orphanNotAllowedCom = [...srcCom.keys()].filter(k => !comJsonCanon.has(canonComarca(k)) && !policyOrphanCom.has(k));
    const orphanWebCom = [...comWeb].filter(k => !comJsonCanon.has(canonComarca(k)));
    const orphanPngCom = [...comPng].filter(k => !comJsonCanon.has(canonComarca(k)));
    const stalePolicyCom = [...policyCom].filter(c => {
      const b = canonComarca(c);
      return (comManifestByCanon.get(b) || []).length || (comWebByCanon.get(b) || []).length || (comPngByCanon.get(b) || []).length || (comSrcByCanon.get(b) || []).length;
    });

    for (const c of comMissingWithAsset) errors.push(`Imagen de comarca sin manifiesto/WebP canónico: ${c}`);
    for (const c of extraCom) errors.push(`Entrada huérfana en el manifiesto de comarques: ${c}`);
    for (const k of orphanNotAllowedCom) errors.push(`Fuente de comarca huérfana no permitida: ${k}`);
    for (const k of orphanWebCom) errors.push(`WebP de comarca huérfano en el build: ${k}`);
    for (const k of orphanPngCom) {
      if (!policyOrphanCom.has(k)) errors.push(`PNG de comarca huérfano no permitido: ${k}`);
    }
    for (const k of orphanPolicyCom) errors.push(`Fuente huérfana de comarca permitida pero presente en datos/manifiesto/WebP: ${k}`);
    for (const c of stalePolicyCom) errors.push(`Política de fallback de comarca obsoleta: ${c}`);
    for (const c of policyCom) if (!comJsonCanon.has(canonComarca(c))) errors.push(`Política de fallback de comarca inexistente en los datos: ${c}`);
    for (const k of comManifest) {
      if (!comJsonCanon.has(canonComarca(k))) continue;
      if (!srcCom.has(k)) errors.push(`Manifiesto de comarca sin fuente: ${k}`);
      if (!comWeb.has(k)) errors.push(`Manifiesto de comarca sin WebP: ${k}`);
    }
    for (const k of srcCom.keys()) {
      if (!comJsonCanon.has(canonComarca(k))) continue;
      if (!comManifest.has(k)) errors.push(`Fuente de comarca sin manifiesto: ${k}`);
      if (!comWeb.has(k)) errors.push(`Fuente de comarca sin WebP: ${k}`);
    }
    for (const k of comWeb) {
      if (!comJsonCanon.has(canonComarca(k))) continue;
      if (!comManifest.has(k)) errors.push(`WebP de comarca sin manifiesto: ${k}`);
    }
    for (const k of comPng) {
      if (!comJsonCanon.has(canonComarca(k))) continue;
      if (!comWeb.has(k)) errors.push(`PNG de comarca sin WebP: ${k}`);
    }

    const canonCounts = new Map();
    for (const k of comManifest) addMap(canonCounts, canonComarca(k), k);
    const comCanonBases = canonCounts.size;
    const comAliasEntries = [...canonCounts.values()].reduce((n, arr) => n + Math.max(0, arr.length - 1), 0);

    const unsupportedPublicMuni = listFiles(path.join(ROOT, "public/escudos")).filter(f => ANY_IMAGE_EXT.test(f) && !PUBLIC_EXT.test(f));
    const unsupportedPublicCom = listFiles(path.join(ROOT, "public/escudos_comarcas")).filter(f => ANY_IMAGE_EXT.test(f) && !PUBLIC_EXT.test(f));
    const unsupportedSrcMuni = listFiles(path.join(ROOT, "escudos_src")).filter(f => !SRC_EXT.test(f) && f !== "pendientes.txt");
    const unsupportedSrcCom = listFiles(path.join(ROOT, "escudos_comarcas_src")).filter(f => !SRC_EXT.test(f) && f !== "pendientes.txt");
    for (const f of unsupportedPublicMuni) errors.push(`Formato público no soportado en escudos/: ${f}`);
    for (const f of unsupportedPublicCom) errors.push(`Formato público no soportado en escudos_comarcas/: ${f}`);
    for (const f of unsupportedSrcMuni) errors.push(`Formato de fuente no soportado en escudos_src/: ${f}`);
    for (const f of unsupportedSrcCom) errors.push(`Formato de fuente no soportado en escudos_comarcas_src/: ${f}`);

    const verify = [];
    const addVerify = (p, expected, label) => { if (exists(p)) verify.push({ p, expected, label }); };
    for (const c of muniManifest) addVerify(path.join(ROOT, "public/escudos", `${c}.webp`), "webp", `WebP municipal ${c}`);
    for (const [code, f] of srcMuni) addVerify(path.join(ROOT, "escudos_src", f), expectedFormat(path.extname(f)), `Fuente municipal ${code}`);
    for (const c of muniPng) addVerify(path.join(ROOT, "public/escudos", `${c}.png`), "png", `PNG municipal ${c}`);
    for (const k of comManifest) addVerify(path.join(ROOT, "public/escudos_comarcas", `${k}.webp`), "webp", `WebP de comarca ${k}`);
    for (const [name, f] of srcCom) addVerify(path.join(ROOT, "escudos_comarcas_src", f), expectedFormat(path.extname(f)), `Fuente de comarca ${name}`);
    for (const k of comPng) addVerify(path.join(ROOT, "public/escudos_comarcas", `${k}.png`), "png", `PNG de comarca ${k}`);
    for (const k of comWeb) addVerify(path.join(ROOT, "public/escudos_comarcas", `${k}.webp`), "webp", `WebP de comarca ${k}`);

    for (const item of verify) {
      try {
        const meta = await sharp(item.p).metadata();
        if (!meta.width || !meta.height) throw new Error("sin dimensiones");
        if (meta.format !== item.expected) throw new Error(`formato ${meta.format}, se esperaba ${item.expected}`);
      } catch (e) {
        errors.push(`${item.label}: imagen inválida (${e.message})`);
      }
    }

    if (unacceptedMissingMuni.length) {
      const msg = `Faltan escudos municipales sin política de fallback: ${unacceptedMissingMuni.join(", ")}`;
      if (strict) errors.push(msg); else warnings.push(msg);
    }
    if (comUnaccepted.length) {
      const msg = `Faltan escudos de comarca sin política de fallback: ${comUnaccepted.join(", ")}`;
      if (strict) errors.push(msg); else warnings.push(msg);
    }

    console.log(`Manifiesto municipals: ${muniManifest.size} · WebP públicos: ${muniWeb.size} · JSON: ${codes.length} · fallback aceptados: ${policyMuni.size}`);
    console.log(`Manifiesto comarques: ${comManifest.size} (${comCanonBases} bases canónicas + ${comAliasEntries} aliases) · WebP públicos: ${comWeb.size} · JSON: ${comarques.length} · fallback aceptados: ${policyCom.size}`);
    console.log(`Fuentes huérfanas permitidas: municipals ${[...policyOrphanMuni].join(", ") || "ninguna"} · comarques ${[...policyOrphanCom].join(", ") || "ninguna"}`);
    console.log(`Fallbacks genéricos documentados: ${policyMuni.size} municipis / ${policyCom.size} comarques (scripts/escudos-fallbacks.json)`);
    if (warnings.length) console.log(warnings.map(w => `AVIS: ${w}`).join("\n"));
    if (errors.length) {
      console.error(errors.map(e => `ERROR: ${e}`).join("\n"));
      process.exit(1);
    }
    console.log("OK: manifest, datos, fuentes, WebP/PNG i formats coherents.");
  }
};

main().catch(e => {
  console.error(`ERROR: ${e.message}`);
  process.exit(1);
});