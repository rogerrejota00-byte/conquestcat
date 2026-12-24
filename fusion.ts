// ============================================================
// fusion.ts · Animación de fusión de territorios (Conquesta Catalunya)
// ============================================================
// Qué ve el jugador:
//   1. Impacto: el territorio perdido parpadea en blanco.
//   2. Marea: un disco del color ganador crece desde la frontera, recortado
//      al territorio conquistado, con borde suave y un anillo luminoso.
//   3. Chispas: trazos radiales que salen del punto de contacto.
//   4. El escudo del imperio se revela con la marea, se recoloca con una
//      transición suave y "sella" con un pequeño rebote.
//   5. El escudo del imperio derrotado se desvanece.
//
// Diseño: todo el efecto son ~10 elementos SVG, sea cual sea el tamaño del
// imperio (nada de animar cientos de <path> a la vez).
// Todos los tamaños de trazo están en píxeles de pantalla (se convierten a
// unidades del mapa con ctx.scale()), así que se ven igual con cualquier zoom.

// [nombre, comarca, población, path, cx, cy, vecinos, codi, icx, icy, ir]
// (icx, icy, ir) = mayor círculo inscrito del municipio: ahí cabe siempre un escudo.
export type MuniLike = readonly [string, string, number, string, number, number, readonly number[], string, number, number, number];

export interface FusionCtx {
  defs: SVGDefsElement;            // <defs> del SVG
  fx: SVGGElement;                 // capa de efectos (encima de todo)
  emb: SVGGElement;                // capa de escudos (encima de los municipios, debajo de fx)
  M: readonly MuniLike[];
  P: readonly SVGPathElement[];    // un <path> por municipio
  bb: (i: number) => DOMRect;      // bbox cacheado de un municipio
  scale: () => number;             // píxeles de pantalla por unidad de mapa
  members: (empire: number) => ReadonlySet<number>;
  empires: () => Iterable<number>;       // ids de todos los imperios vivos (G.E.keys())
  color: (empire: number) => string;
  emblem: (empire: number) => string;   // URL del escudo (p. ej. "escudo.png" o `escuts/${codi}.svg`)
  badge?: (empire: number) => string;   // escudo predeterminado compartido (si falta la imagen); si no se da, escudo genérico
  paint: (i: number) => void;           // pinta el municipio con el color de su dueño actual
  speed: () => number;
}

export interface FusionJob {
  winner: number;
  loser: number;
  kept: number[];                  // municipios que ya eran del ganador
  gained: number[];                // municipios conquistados
  origin: [number, number];        // punto de contacto (ver borderOrigin)
  border?: string;                // path "d" de la frontera compartida (la marea nace en toda ella)
  contour?: string;               // path "d" del contorno exterior del nuevo territorio ganador (trazo progresivo)
}

export const EMBLEM_OPACITY = 0.6; // 0.9 tapa demasiado el mapa; 0.5-0.65 deja ver fronteras y resaltados

const NS = "http://www.w3.org/2000/svg";
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const rnd = (x: number) => { const v = Math.sin(x) * 43758.5453; return v - Math.floor(v); };

function el<K extends keyof SVGElementTagNameMap>(
  tag: K, attrs: Record<string, string | number> = {}, parent?: Element,
): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  parent?.appendChild(e);
  return e;
}

function animate(e: Element, kf: Keyframe[], opt: KeyframeAnimationOptions) {
  if ("animate" in e) (e as Element).animate(kf, opt);
}

const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Punto de arranque de la onda: DENTRO del municipio conquistado `a`, en el lado que mira al ganador `b`.
 * Se calcula con el círculo inscrito de `a`, así que cae siempre dentro del territorio conquistado
 * (y se ve la onda desde el primer instante) sea cual sea el tamaño de los dos municipios.
 */
export function borderOrigin(M: readonly MuniLike[], a: number, b: number): [number, number] {
  const ax = M[a][8], ay = M[a][9], dx = M[b][8] - ax, dy = M[b][9] - ay, d = Math.hypot(dx, dy) || 1;
  const t = Math.min(M[a][10] * 0.85, d / 2);
  return [ax + (dx / d) * t, ay + (dy / d) * t];
}

// ---------- geometría ----------
interface Pos { x: number; y: number; s: number }
const tf = (p: Pos, m = 1) => `translate(${p.x}px,${p.y}px) scale(${p.s * m})`;

function box(c: FusionCtx, ids: number[]) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const i of ids) {
    const r = c.bb(i);
    x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y);
    x1 = Math.max(x1, r.x + r.width); y1 = Math.max(y1, r.y + r.height);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Un escudo grande centrado en el territorio (mezcla centro del bbox y media de centroides). */
function layout(c: FusionCtx, ids: number[]): Pos {
  const b = box(c, ids);
  let mx = 0, my = 0;
  for (const i of ids) { mx += c.M[i][4]; my += c.M[i][5]; }
  mx /= ids.length; my /= ids.length;
  return { x: (b.x + b.w / 2 + mx) / 2, y: (b.y + b.h / 2 + my) / 2, s: Math.max(40, Math.min(b.w, b.h) * 0.9) };
}


// Un solo <path> para N municipios: recortar con cientos de <use> es lo que más cuesta por frame.
// "M0 0" delante mantiene correcto un "d" que empiece con "m" relativa.
const onePath = (c: FusionCtx, ids: readonly number[]) => `<path d="${ids.map(i => "M0 0" + c.M[i][3]).join("")}"/>`;
const BIG = 80;   // a partir de aquí: onda circular, sin máscara, chispas ni contorno

// ---------- escudos ----------
interface Emb { root: SVGGElement; clip: SVGClipPathElement; inner: SVGGElement; g: SVGGElement; pos: Pos }
const embs = new Map<number, Emb>();                 // escudo grande de imperios con >1 municipio
const singles = new Map<number, SVGImageElement>();  // escudo pequeño de municipios sueltos (solo los visibles)
const busy = new Set<number>();                      // ganadores con fusión en curso
const dying = new Set<SVGImageElement>();            // escudos sueltos en pleno desvanecimiento
const pool: SVGImageElement[] = [];                  // <image> de escudos sueltos ya creados y libres (se reutilizan: sin crear/eliminar nodos en cada barrido)
const imgId = new WeakMap<SVGImageElement, number>(); // id actual de cada <image> del pool (para el fallback de error)
let lastCtx: FusionCtx | null = null;
const live = new Set<() => void>();                  // fusiones activas (para abortarlas al reiniciar)
let uid = 0, idsReady = false;

export const MIN_PX = 22;          // un escudo suelto solo se crea si mide al menos esto en pantalla
export const MAX_SINGLES = 120;    // tope de escudos sueltos vivos a la vez (por defecto; syncEmblems acepta otro con opts.maxSingles)
export const SINGLE_OPACITY = 0.9;

const FALLBACK = "data:image/svg+xml," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -60 100 120"><path d="M-40-50H40V10C40 40 12 56 0 62-12 56-40 40-40 10Z" fill="#ffffff33" stroke="#ffffffcc" stroke-width="5"/></svg>');

function ensureIds(c: FusionCtx) {
  if (idsReady) return;
  c.P.forEach((p, i) => { if (!p.id) p.id = "m" + i; });
  idsReady = true;
}

function mkImage(c: FusionCtx, id: number, attrs: Record<string, string | number>) {
  const img = el("image", { href: c.emblem(id), preserveAspectRatio: "xMidYMid meet", "pointer-events": "none", ...attrs });
  img.addEventListener("error", () => img.setAttribute("href", c.badge ? c.badge(id) : FALLBACK), { once: true });   // escudo que falta → predeterminado compartido
  return img;
}

/** <image> reutilizable para un escudo suelto: del pool si hay, si no uno nuevo. */
function acquireSingle(c: FusionCtx, id: number, x: number, y: number, s: number): SVGImageElement {
  lastCtx = c;
  let img = pool.pop();
  if (!img) {
    img = el("image", { preserveAspectRatio: "xMidYMid meet", "pointer-events": "none" }) as SVGImageElement;
    const im = img;
    im.addEventListener("error", () => {   // escudo que falta → predeterminado compartido (solo si aún no lo es)
      const cc = lastCtx, i = imgId.get(im);
      if (!cc || i === undefined) return;
      const fb = cc.badge ? cc.badge(i) : FALLBACK;
      if (im.getAttribute("href") !== fb) im.setAttribute("href", fb);
    });
  }
  imgId.set(img, id);
  let cp = document.getElementById("sclip-" + id) as SVGClipPathElement | null;
  if (!cp) {
    cp = el("clipPath", { id: "sclip-" + id }, c.defs);
    el("use", { href: "#m" + id }, cp);
  }
  img.setAttribute("clip-path", `url(#sclip-${id})`);
  img.setAttribute("href", c.emblem(id));
  img.setAttribute("x", String(x)); img.setAttribute("y", String(y));
  img.setAttribute("width", String(s)); img.setAttribute("height", String(s));
  img.setAttribute("opacity", String(SINGLE_OPACITY));
  img.removeAttribute("display");
  img.style.opacity = ""; img.style.filter = "";
  return img;
}

function releaseSingle(img: SVGImageElement) {
  img.setAttribute("display", "none");   // se queda en el DOM, oculto, para reutilizarlo
  imgId.delete(img);
  pool.push(img);
}

function ensureEmb(c: FusionCtx, id: number): Emb {
  let e = embs.get(id);
  if (e) return e;
  const clip = el("clipPath", { id: "fclip-" + id }, c.defs);
  const root = el("g", { "clip-path": `url(#fclip-${id})`, "pointer-events": "none" }, c.emb);
  const inner = el("g", {}, root);                   // aquí se pone la máscara SOLO mientras dura la fusión
  const g = el("g", {}, inner);
  g.appendChild(mkImage(c, id, { x: -0.5, y: -0.5, width: 1, height: 1, opacity: EMBLEM_OPACITY }));
  e = { root, clip, inner, g, pos: { x: 0, y: 0, s: 0 } };
  embs.set(id, e);
  return e;
}

function removeEmb(id: number, fade = 0) {
  const e = embs.get(id);
  if (!e) return;
  embs.delete(id);
  const kill = () => { e.root.remove(); e.clip.remove(); };
  if (reduced() || fade <= 0) kill();
  else { animate(e.root, [{ opacity: 1 }, { opacity: 0 }], { duration: fade, fill: "forwards" }); setTimeout(kill, fade); }
}

function dropSingle(id: number) {
  const img = singles.get(id);
  if (!img) return;
  singles.delete(id);
  if (reduced()) { releaseSingle(img); return; }
  dying.add(img);
  animate(img, [{ opacity: SINGLE_OPACITY }, { opacity: 0 }], { duration: 150 });
  setTimeout(() => { if (dying.delete(img)) releaseSingle(img); }, 150);
}

// ---------- foco: escudos de imperios en foco a opacidad 1, el resto gris y apagado ----------
let emblemKeep: ((id: number) => boolean) | null = null;
const EMB_DIM_FILTER = "var(--dim-emb-filter)", EMB_DIM_OPACITY = "var(--dim-emb-opacity)";   // definidas en style.css
function applyEmblemFocus() {
  const st = (e: SVGElement, keep: boolean) => {
    if (!emblemKeep) { e.style.opacity = ""; e.style.filter = ""; return; }
    e.style.opacity = keep ? "1" : EMB_DIM_OPACITY; e.style.filter = keep ? "" : EMB_DIM_FILTER;
  };
  embs.forEach((e, id) => {
    const keep = !!emblemKeep && emblemKeep(id);
    e.root.style.opacity = ""; e.root.style.filter = emblemKeep && !keep ? EMB_DIM_FILTER : "";
    const img = e.g.firstElementChild as SVGElement | null;
    if (img) st(img, keep);   // el <image> lleva su propio opacity (EMBLEM_OPACITY): en foco se fuerza a 1
  });
  singles.forEach((img, id) => st(img, !!emblemKeep && emblemKeep(id)));
}
/** `keep(id)` = el escudo del imperio `id` queda nítido y a opacidad 1; el resto se apaga. `null` = todo normal. */
export function setEmblemFocus(keep: ((id: number) => boolean) | null) { emblemKeep = keep; applyEmblemFocus(); }

/** Estado estable del escudo grande de un imperio (sin animar). */
export function refreshEmblem(c: FusionCtx, empire: number) {
  ensureIds(c);
  const ids = [...c.members(empire)];
  if (ids.length <= 1) { removeEmb(empire); return; }
  const e = ensureEmb(c, empire);
  e.clip.innerHTML = onePath(c, ids);
  e.pos = layout(c, ids);
  e.g.style.transform = tf(e.pos);
  applyEmblemFocus();
}

/**
 * Sincroniza los escudos con lo que se ve. Llámalo (con requestAnimationFrame) cuando cambie la
 * cámara y tras cada cambio de imperios. Coste: un barrido aritmético de los imperios.
 *  - imperios con >1 municipio: escudo grande (se crea si falta).
 *  - municipios sueltos: escudo pequeño en su círculo inscrito, solo si está en pantalla,
 *    mide >= MIN_PX y entra en el tope MAX_SINGLES (se priorizan los más grandes).
 * `view` = rectángulo del mapa que se ve en pantalla (en unidades de mapa).
 * `opts.scale` = píxeles por unidad de mapa de esa vista (por defecto c.scale(), la actual): permite
 * sincronizar con la vista DESTINO antes de animar la cámara. `opts.maxSingles` = tope temporal de singles.
 */
function empireVisible(c: FusionCtx, id: number, view: { x: number; y: number; w: number; h: number }) {
  for (const i of c.members(id)) {
    const r = c.bb(i);
    if (r.x + r.width >= view.x && r.x <= view.x + view.w && r.y + r.height >= view.y && r.y <= view.y + view.h) return true;
  }
  return false;
}
export function syncEmblems(c: FusionCtx, view: { x: number; y: number; w: number; h: number }, opts: { scale?: number; maxSingles?: number; focusIds?: Set<number> } = {}) {
  ensureIds(c);
  const k = opts.scale ?? c.scale(), cand: number[] = [];
  const focus = opts.focusIds;
  for (const id of c.empires()) {
    if (c.members(id).size > 1) {
      if (!empireVisible(c, id, view)) { if (embs.has(id) && !busy.has(id)) removeEmb(id); continue; }
      if (!embs.has(id) && !busy.has(id) && (!focus || focus.has(id))) refreshEmblem(c, id);
      continue;
    }
    const m = c.M[id], r = m[10];
    if (2 * r * k < MIN_PX) continue;
    if (m[8] + r < view.x || m[8] - r > view.x + view.w || m[9] + r < view.y || m[9] - r > view.y + view.h) continue;
    cand.push(id);
  }
  cand.sort((a, b) => c.M[b][10] - c.M[a][10]);
  const want = new Set(cand.slice(0, opts.maxSingles ?? MAX_SINGLES));
  for (const id of [...singles.keys()]) if (!want.has(id)) dropSingle(id);
  let fresh = 0;
  want.forEach(id => { if (!singles.has(id) && (!focus || focus.has(id))) fresh++; });
  const fade = !reduced() && fresh <= 20;   // muchos a la vez (zoom out): sin fundido, para no lanzar decenas de animaciones
  want.forEach(id => {
    if (singles.has(id)) return;
    if (focus && !focus.has(id)) return;   // no crear escudos fuera del foco de batalla
    const m = c.M[id], s = m[10] * 1.84;
    const img = acquireSingle(c, id, m[8] - s / 2, m[9] - s / 2, s);
    if (img.parentNode !== c.emb) c.emb.appendChild(img);
    singles.set(id, img);
    if (fade) animate(img, [{ opacity: 0 }, { opacity: SINGLE_OPACITY }], { duration: 220 });
  });
  applyEmblemFocus();
}

/** Borra todo (al reiniciar o salir de la simulación). Aborta fusiones en curso sin pintar nada. */
export function resetFusion() {
  live.forEach(f => f());
  live.clear(); busy.clear();
  [...embs.keys()].forEach(id => removeEmb(id));
  singles.forEach(i => i.remove());
  singles.clear();
  dying.forEach(i => i.remove());
  dying.clear();
  pool.forEach(i => i.remove());   // el pool vive en c.emb: se vacía con la capa
  pool.length = 0;
  idsReady = false;
}

// ---------- la animación ----------
// La marea nace en TODA la frontera compartida y avanza hacia el interior del territorio perdido:
// es la propia frontera con un trazo redondeado cuyo grosor crece (= dilatación de la frontera).
// Color y escudo usan la misma geometría y el mismo reloj, así que van siempre a la vez.
// (style inline: la regla global `path{}` de style.css pisa los atributos SVG y activa vector-effect.)
const PS = "fill:none;stroke-linecap:round;stroke-linejoin:round;vector-effect:none;transition:none;";

export function playFusion(c: FusionCtx, j: FusionJob): { done: Promise<void>; cancel: () => void } {
  ensureIds(c);
  const sp = Math.max(0.25, c.speed());
  const D = 1900 / sp;
  const [ox, oy] = j.origin;
  const id = ++uid;
  const merged = [...j.kept, ...j.gained];
  const big = j.gained.length > BIG;
  const k = 1 / Math.max(1e-6, c.scale());            // unidades de mapa por píxel
  const color = c.color(j.winner);

  // frontera compartida (si no hay, la marea nace de un punto)
  const border = j.border && j.border.length > 0 ? j.border : `M${ox} ${oy}l.01 0`;
  const fxg = el("g", { "pointer-events": "none" }, c.fx);
  const bp = el("path", { d: border, style: "fill:none;stroke:none;vector-effect:none" }, fxg);   // solo para medir
  // frontera compartida que se disuelve con la animacion (capa superior fx, encima de todo)
  // [ROLLBACK] stroke-width:1 → 0.5, opacity:1 → 0.6 para que contourEl sobresalga
  const borderDissolve = !big && j.border && j.border.length > 0 ? el("path", { d: j.border, style: `${PS}stroke:${color};stroke-width:0.5;opacity:0.6;vector-effect:non-scaling-stroke` }, fxg) : null;
  // contorno exterior del nuevo territorio: trazo progresivo (stroke-dashoffset recorre la línea)
  // [ROLLBACK] stroke-width:2 → 3 para que el contorno blanco sobresalga sobre borderDissolve
  const contourEl = !big && j.contour && j.contour.length > 0 ? el("path", { d: j.contour, style: `${PS}stroke:#fff;stroke-width:3;opacity:1;vector-effect:non-scaling-stroke;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:1` }, fxg) : null;
  let contourLen = 0;
  if (contourEl) { contourLen = contourEl.getTotalLength(); contourEl.style.strokeDasharray = String(contourLen); contourEl.style.strokeDashoffset = String(contourLen); }
  const BL = big ? 0 : bp.getTotalLength(), NB = big ? 0 : 200;
  const pts: [number, number][] = [];
  for (let n = 0; n < NB; n++) { const q = bp.getPointAtLength((BL * n) / (NB - 1)); pts.push([q.x, q.y]); }

  // distancia máxima desde la frontera hasta lo conquistado = radio final de la marea
  let R = 0;
  for (const i of j.gained) {
    const r = c.bb(i);
    for (const [x, y] of [[r.x, r.y], [r.x + r.width, r.y], [r.x, r.y + r.height], [r.x + r.width, r.y + r.height]]) {
      let dm = big ? Math.hypot(x - ox, y - oy) : 1e12;
      for (const p of pts) dm = Math.min(dm, Math.hypot(x - p[0], y - p[1]));
      R = Math.max(R, dm);
    }
  }
  R = R * 1.03 + 4;

  // --- escudos: preparar el del ganador y desvanecer el del perdedor ---
  const e = ensureEmb(c, j.winner);
  busy.add(j.winner);
  for (const i of merged) {
    const img = big ? singles.get(i) : undefined;
    if (img) { singles.delete(i); releaseSingle(img); } else dropSingle(i);   // en masa: sin decenas de fundidos
  }
  const w0 = c.M[j.winner];
  const hadBig = e.pos.s > 0;
  const prev: Pos = hadBig ? { ...e.pos } : { x: w0[8], y: w0[9], s: w0[10] * 1.84 };
  e.pos = layout(c, merged);
  e.clip.innerHTML = onePath(c, merged);
  // máscara temporal (mask-type:alpha): lo que ya era del ganador (si ya tenía escudo grande) + la MISMA marea que el color
  const mb = box(c, merged), pad = Math.max(mb.w, mb.h) * 0.5 + 10;   // máscara ajustada al territorio: mucho menos que rasterizar
  const mask = big ? null : el("mask", { id: "fm" + id, maskUnits: "userSpaceOnUse", x: mb.x - pad, y: mb.y - pad, width: mb.w + 2 * pad, height: mb.h + 2 * pad, style: "mask-type:alpha" }, c.defs);
  let wave: SVGPathElement | null = null;
  if (mask) {
    mask.innerHTML = (hadBig ? onePath(c, j.kept) : "") + `<path d="${border}" style="${PS}stroke:#fff;stroke-width:0"/>`;
    wave = mask.lastElementChild as SVGPathElement;
    e.inner.setAttribute("mask", `url(#fm${id})`);
  }
  e.g.style.transform = tf(e.pos);
  // escudo del ganador a opacidad total durante la fusión
  const wImg = e.g.firstElementChild as SVGImageElement | null;
  if (wImg) { wImg.style.opacity = "1"; wImg.setAttribute("opacity", "1"); }
  if (!reduced() && hadBig)
    animate(e.g, [{ transform: tf(prev) }, { transform: tf(e.pos) }], { duration: D * 0.72, delay: D * 0.08, easing: "cubic-bezier(.65,0,.35,1)", fill: "backwards" });
  removeEmb(j.loser, 350 / sp);

  // --- marea de color: capa POR DEBAJO de los escudos, recortada al territorio conquistado ---
  const gb = box(c, j.gained);
  const gclip = el("clipPath", { id: "fgc" + id }, c.defs);
  gclip.innerHTML = onePath(c, j.gained);
  const under = el("g", { "pointer-events": "none" });
  c.emb.parentNode!.insertBefore(under, c.emb);
  const TU = el("g", { "clip-path": `url(#fgc${id})` }, under);
  const glow = big ? null : el("path", { d: border, style: `${PS}stroke:${color};stroke-width:0;opacity:0` }, TU);
  const ring = big ? null : el("path", { d: border, style: `${PS}stroke:#fff;stroke-width:0;opacity:0` }, TU);
  const disc = big
    ? el("circle", { cx: ox, cy: oy, r: 0, fill: color }, TU)
    : el("path", { d: border, style: `${PS}stroke:${color};stroke-width:0` }, TU);

  // --- flash de impacto (encima) ---
  const T = el("g", { "clip-path": `url(#fgc${id})` }, fxg);
  const flash = el("rect", { x: gb.x - 5, y: gb.y - 5, width: gb.w + 10, height: gb.h + 10, fill: "#fff", opacity: 0 }, T);

  // --- chispas: nacen en puntos de la frontera y salen hacia el interior del territorio perdido ---
  const inGained = (x: number, y: number) => {
    const pt = new DOMPoint(x, y);
    for (const i of j.gained) {
      const r = c.bb(i);   // filtro barato antes de isPointInFill
      if (x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height && c.P[i].isPointInFill(pt)) return true;
    }
    return false;
  };
  const off = Math.max(2, 3 * k);
  const sparks: { x: number; y: number; nx: number; ny: number; v: number; l: number }[] = [];
  for (let n = 0; n < (big ? 0 : 36); n++) {
    const v = 0.45 + rnd(n * 78.2) * 0.55, l = 8 + rnd(n * 37.7) * 16;
    if (BL < 1) { const a = (n / 36) * Math.PI * 2; sparks.push({ x: ox, y: oy, nx: Math.cos(a), ny: Math.sin(a), v, l }); continue; }
    const s0 = BL * rnd(n * 12.9 + 1), p = bp.getPointAtLength(s0);
    const p1 = bp.getPointAtLength(Math.max(0, s0 - 1)), p2 = bp.getPointAtLength(Math.min(BL, s0 + 1));
    let tx = p2.x - p1.x, ty = p2.y - p1.y; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    let nx = -ty, ny = tx;
    if (!inGained(p.x + nx * off, p.y + ny * off)) { nx = -nx; ny = -ny; if (!inGained(p.x + nx * off, p.y + ny * off)) continue; }
    sparks.push({ x: p.x, y: p.y, nx, ny, v, l });
  }
  const sw = el("path", { style: `${PS}stroke:#fff;stroke-width:${2 * k}` }, fxg);
  const sc = el("path", { style: `${PS}stroke:${color};stroke-width:${3.2 * k}` }, fxg);

  let raf = 0, finished = false, resolve!: () => void, painted = 0;
  const paintUpTo = (n: number) => { while (painted < Math.min(n, j.gained.length)) c.paint(j.gained[painted++]); };
  const done = new Promise<void>(r => (resolve = r));

  const abort = () => {                                // reinicio: limpiar sin pintar
    if (finished) return;
    finished = true; cancelAnimationFrame(raf);
    fxg.remove(); under.remove(); gclip.remove(); mask?.remove();
    e.inner.removeAttribute("mask"); e.inner.style.opacity = ""; busy.delete(j.winner); live.delete(abort); resolve();
  };
  live.add(abort);
  const finish = () => {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(raf);
    live.delete(abort); busy.delete(j.winner);
    paintUpTo(j.gained.length);                        // nada queda sin pintar
    e.inner.removeAttribute("mask"); e.inner.style.opacity = ""; mask?.remove();
    fxg.remove(); under.remove(); gclip.remove();
    resolve();
  };

  if (reduced()) { finish(); return { done, cancel: finish }; }

  const t0 = performance.now();
  const run = (now: number) => {
    const t = clamp((now - t0) / D, 0, 1);
    const tb = clamp((t - 0.08) / 0.72, 0, 1);         // fase de marea
    const w = 2 * R * easeInOut(tb);                   // grosor del trazo = 2 × distancia recorrida desde la frontera

    flash.setAttribute("opacity", String(t < 0.14 ? Math.sin((t / 0.14) * Math.PI) * 0.5 : 0));
    const ringOp = tb <= 0 || tb >= 1 ? 0 : 1 - Math.pow(tb, 4);
    if (big) {
      disc.setAttribute("r", String(R * easeInOut(tb)));
      e.inner.style.opacity = String(0.35 + 0.65 * tb);
    } else {
      disc.style.strokeWidth = String(w);
      wave!.style.strokeWidth = String(w);             // el escudo se revela con la misma forma
      ring!.style.strokeWidth = String(w + 4.8 * k); ring!.style.opacity = String(ringOp);
      glow!.style.strokeWidth = String(w + 32 * k); glow!.style.opacity = String(ringOp * 0.4);
    }
    if (borderDissolve) borderDissolve.style.opacity = String(Math.max(0, 1 - tb));
    if (contourEl) contourEl.style.strokeDashoffset = String(contourLen * Math.max(0, 1 - easeOut(tb)));

    // chispas
    const ts = clamp((t - 0.06) / 0.9, 0, 1), head0 = easeOut(ts), fade = 1 - ts * ts;
    let dw = "", dc = "";
    sparks.forEach((s, n) => {
      const head = R * 0.95 * s.v * head0;
      const tail = Math.max(0, head - s.l * k * (1 - ts));
      const seg = `M${s.x + s.nx * tail} ${s.y + s.ny * tail}L${s.x + s.nx * head} ${s.y + s.ny * head}`;
      if (n % 3 === 0) dw += seg; else dc += seg;
    });
    sw.setAttribute("d", dw); sw.style.opacity = String(fade);
    sc.setAttribute("d", dc); sc.style.opacity = String(fade * 0.9);

    // la marea ya cubre todo en t=0.8: se pinta por lotes debajo, sin un frame pesado al final
    if (t > 0.8) paintUpTo(Math.ceil(j.gained.length * Math.min(1, (t - 0.8) / 0.18)));
    if (t < 1) raf = requestAnimationFrame(run); else finish();
  };
  raf = requestAnimationFrame(run);
  return { done, cancel: finish };
}