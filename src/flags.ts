/* España: la bandera del dueño es el fondo de todo su territorio. */
const NS = "http://www.w3.org/2000/svg";
interface FlagDeps {
  gg: SVGGElement;                       // capa de territorios
  emblems: SVGGElement;                  // capa de escudos (sobra cuando hay banderas)
  P: () => SVGPathElement[];
  path: (i: number) => string;
  empires: () => [id: number, members: Set<number>][];
  flag: (id: number) => string | null;   // URL de la bandera, o null
  on: () => boolean;                     // simulación de España con banderas
}
let d: FlagDeps, layer: SVGGElement, held = false;
const nodes = new Map<number, { g: SVGGElement; key: string }>();

// Proporción real de cada bandera: un SVG con viewBox ignora "slice", así que el recorte se calcula aquí
const ratios = new Map<string, number>();
let syncRaf = 0;
function scheduleFlagSync() {
  if (syncRaf) return;
  syncRaf = requestAnimationFrame(() => { syncRaf = 0; syncFlags(); });
}
function ratio(url: string): number {
  if (!ratios.has(url)) {
    ratios.set(url, 1.5);
    const im = new Image();
    im.onload = () => {
      if (!im.naturalHeight) return;
      const r = im.naturalWidth / im.naturalHeight;
      if (Math.abs(r - (ratios.get(url) ?? 1.5)) < 0.001) return;
      ratios.set(url, r);
      for (const [id, n] of nodes) if (d.flag(id) === url) n.key = "";
      scheduleFlagSync();
    };
    im.src = url;
  }
  return ratios.get(url)!;
}

export function initFlags(deps: FlagDeps) {
  d = deps;
  layer = document.createElementNS(NS, "g");
  layer.setAttribute("pointer-events", "none");
  d.gg.after(layer);
  // el atenuado del combate se copia a la bandera
  new MutationObserver(() => { if (d.on()) dim(); }).observe(d.gg, { subtree: true, attributes: true, attributeFilter: ["class"] });
}

// El color base nunca asoma bajo una bandera (ni al atenuar ni al fundir)
function hideFill(id: number, members: Set<number>) {
  const has = !!d.flag(id), P = d.P();
  for (const i of members) if (P[i].classList.contains("has-flag") !== has) P[i].classList.toggle("has-flag", has);
}

function dim() {
  for (const [id, members] of d.empires()) {
    hideFill(id, members);
    const n = nodes.get(id), first = members.values().next().value;
    // se oscurece, no se transparenta: con opacidad se vería lo de debajo
    if (n && first !== undefined) n.g.style.filter = d.P()[first].classList.contains("dim") ? "brightness(.3)" : "";
  }
}

/** Bandera de `id` cubriendo `ids`, recortada a su forma. */
function draw(id: number, url: string, ids: number[], clip: string) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const i of ids) { const b = d.P()[i].getBBox(); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height); }
  const q = ratio(url), w = Math.max(x1 - x0, (y1 - y0) * q), h = w / q;   // cubre todo, centrada
  const g = document.createElementNS(NS, "g");
  g.innerHTML = `<clipPath id="${clip}"><path clip-rule="evenodd" d="${ids.map(i => "M0 0" + d.path(i)).join("")}"/></clipPath>
<image href="${url}" x="${(x0 + x1 - w) / 2}" y="${(y0 + y1 - h) / 2}" width="${w}" height="${h}" preserveAspectRatio="none" clip-path="url(#${clip})"/>`;
  layer.appendChild(g);
  return { g, box: [x0, y0, x1, y1] };
}
const keyOf = (ids: number[]) => ids.join(",");
let seq = 0;

/** Cubre `ids` manteniendo la proporción `q` de la bandera. */
function cover(q: number, ids: number[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const i of ids) { const b = d.P()[i].getBBox(); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height); }
  const w = Math.max(x1 - x0, (y1 - y0) * q), h = w / q;
  return { x: (x0 + x1 - w) / 2, y: (y0 + y1 - h) / 2, width: w, height: h, box: [x0, y0, x1, y1] };
}
const pathOf = (ids: number[]) => ids.map(i => "M0 0" + d.path(i)).join("");

/** Destello en el contorno del imperio resultante. */
function outline(path: string, ms: number) {
  const el = document.createElementNS(NS, "path");
  el.setAttribute("d", path);
  el.setAttribute("pointer-events", "none");
  el.setAttribute("vector-effect", "non-scaling-stroke");
  el.style.cssText = "fill:none;stroke:#ffe066;stroke-width:4px;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 0 6px #ffd000)";
  d.emblems.parentNode!.appendChild(el);
  // Web Animations: style.css anula las animaciones CSS de los path
  el.animate([{ opacity: 0 }, { opacity: 1, offset: .12 }, { opacity: 1, offset: .7 }, { opacity: 0 }],
    { duration: Math.max(700, ms * .8), fill: "forwards" }).onfinish = () => el.remove();
}

/** Fusión en España: la bandera del ganador crece desde su territorio, rompe la frontera como una onda
    y se superpone a la del rival. Devuelve null si el ganador no tiene bandera (fusión normal). */
export function revealFlag(job: { winner: number; kept: number[]; gained: number[]; origin: [number, number]; border?: string; contour?: string | null }, ms: number) {
  const url = d.on() ? d.flag(job.winner) : null;
  if (!url) return null;
  held = true;
  d.emblems.style.display = "none";
  const ids = [...job.kept, ...job.gained].sort((a, b) => a - b), n = ++seq, q = ratio(url);
  const from = cover(q, job.kept), to = cover(q, ids), [x0, y0, x1, y1] = to.box;
  // sin frontera común (ruta marítima) la onda nace en el punto de ataque
  const front = job.border || `M${job.origin[0]} ${job.origin[1]}l0.01 0`;
  const line = (more: string) => `style="fill:none;stroke:#fff;stroke-width:0;stroke-linecap:round;stroke-linejoin:round;${more}" d="${front}"`;
  const g = document.createElementNS(NS, "g");
  g.innerHTML = `<clipPath id="all${n}"><path clip-rule="evenodd" d="${pathOf(ids)}"/></clipPath>
<clipPath id="won${n}"><path clip-rule="evenodd" d="${pathOf(job.gained)}"/></clipPath>
<mask id="wave${n}" maskUnits="userSpaceOnUse" x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}"><path style="fill:#fff;stroke:none" d="${pathOf(job.kept)}"/><path class="w" ${line("vector-effect:none")}/></mask>
<g clip-path="url(#won${n})"><path class="ring" ${line("vector-effect:none;opacity:0")}/></g>
<g clip-path="url(#all${n})"><image href="${url}" preserveAspectRatio="none" mask="url(#wave${n})"/></g>
<path class="crack" ${line("vector-effect:non-scaling-stroke")}/>`;
  layer.appendChild(g);
  nodes.get(job.winner)?.g.remove();   // en t=0 la nueva es idéntica a la anterior
  nodes.delete(job.winner);
  const image = g.querySelector("image")!, wave = g.querySelector<SVGPathElement>(".w")!;
  const ring = g.querySelector<SVGPathElement>(".ring")!, crack = g.querySelector<SVGPathElement>(".crack")!;

  // alcance de la onda: la esquina conquistada más lejana de la frontera
  const len = wave.getTotalLength();
  const pts = Array.from({ length: 80 }, (_, i) => wave.getPointAtLength(len * i / 79));
  let R = 1;
  for (const i of job.gained) {
    const b = d.P()[i].getBBox();
    for (const [x, y] of [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]])
      R = Math.max(R, Math.min(...pts.map(p => Math.hypot(p.x - x, p.y - y))));
  }

  const frame = (p: number) => {
    const e = p * p * (3 - 2 * p), w = 2.2 * R * e;
    for (const k of ["x", "y", "width", "height"] as const) image.setAttribute(k, String(from[k] + (to[k] - from[k]) * e));
    wave.style.strokeWidth = String(w);
    ring.style.strokeWidth = String(w + R * 0.09);              // filo blanco de la onda
    ring.style.opacity = String(p > 0 ? 1 - p * p * p : 0);
    crack.style.strokeWidth = String(3 + 6 * Math.min(1, p * 12));   // la frontera estalla...
    crack.style.opacity = String(Math.max(0, 1 - p * 9));    // fuera en el primer ~10 %          // ...y desaparece
  };

  let raf = 0, t0 = 0, over = false, cancelled = false, resolve!: () => void;
  const done = new Promise<void>(r => { resolve = r; });
  const finish = () => {
    if (over) return; over = true;
    cancelAnimationFrame(raf);
    frame(1);
    image.removeAttribute("mask");
    for (const el of [...g.children].filter(el => el.tagName !== "g" || el.querySelector(".ring"))) if (el.id !== `all${n}`) el.remove();
    nodes.set(job.winner, { g, key: keyOf(ids) });
    held = false; syncFlags();
    if (!cancelled && job.contour) outline(job.contour, ms);
    resolve();
  };
  const tick = (t: number) => {
    t0 ||= t;
    const p = ms > 0 ? Math.min(1, (t - t0) / ms) : 1;
    frame(p);
    if (p < 1) raf = requestAnimationFrame(tick); else finish();
  };
  frame(0);
  raf = requestAnimationFrame(tick);
  return { done, cancel: () => { cancelled = true; finish(); }, finish };
}

/** Mientras dura una fusión, las banderas esperan a que la onda llegue al final. */
export function holdFlags() { held = true; }
export function releaseFlags(done: Promise<unknown>) { done.then(() => { held = false; syncFlags(); }); }

export function syncFlags() {
  const on = d.on();
  d.emblems.style.display = on ? "none" : "";
  if (!on) {
    layer.replaceChildren(); nodes.clear(); held = false;
    d.gg.querySelectorAll(".has-flag").forEach(p => p.classList.remove("has-flag"));
    return;
  }
  if (held) return;
  const alive = new Set<number>();
  for (const [id, members] of d.empires()) {
    const url = d.flag(id); if (!url) continue;
    alive.add(id);
    const ids = [...members].sort((a, b) => a - b), key = keyOf(ids);
    const old = nodes.get(id);
    if (old?.key === key && old.g.isConnected) continue;
    old?.g.remove();
    nodes.set(id, { g: draw(id, url, ids, `flag${id}-${++seq}`).g, key });
  }
  for (const [id, n] of nodes) if (!alive.has(id)) { n.g.remove(); nodes.delete(id); }
  dim();
}