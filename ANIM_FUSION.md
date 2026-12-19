// ============================================================
// Animación de fusión de territorios (Conquesta Catalunya)
// ============================================================
// Componentes:
// 1. createFusionEffects: onda expansiva (halo + 2 ondas + 32 sparks)
// 2. animateFusionMunicipalities: absorción CSS con delay por distancia
// 3. refreshImp/removeImp: imagen única del imperio (clip-path)
// 4. frame: zoom final al territorio completo

const SVG_NS = "http://www.w3.org/2000/svg";

// --- Filtro glow (declarar una vez en defs) ---
// <filter id="fusion-glow" x="-50%" y="-50%" width="200%" height="200%">
//   <feGaussianBlur stdDeviation="4" result="b"/>
//   <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
// </filter>

// --- Motor de onda + partículas ---
function createFusionEffects(
  svg: SVGSVGElement,
  cx: number, cy: number,
  radius: number,
  color: string,
  duration: number
) {
  const group = document.createElementNS(SVG_NS, "g");
  group.setAttribute("pointer-events", "none");
  group.setAttribute("class", "fusion-effects");
  svg.appendChild(group);

  const halo = document.createElementNS(SVG_NS, "circle");
  halo.setAttribute("cx", String(cx)); halo.setAttribute("cy", String(cy));
  halo.setAttribute("r", "0"); halo.setAttribute("fill", "none");
  halo.setAttribute("stroke", color); halo.setAttribute("stroke-width", "9");
  halo.setAttribute("opacity", "0"); halo.setAttribute("filter", "url(#fusion-glow)");
  group.appendChild(halo);

  const wave = document.createElementNS(SVG_NS, "circle");
  wave.setAttribute("cx", String(cx)); wave.setAttribute("cy", String(cy));
  wave.setAttribute("r", "0"); wave.setAttribute("fill", "none");
  wave.setAttribute("stroke", color); wave.setAttribute("stroke-width", "3");
  wave.setAttribute("vector-effect", "non-scaling-stroke");
  group.appendChild(wave);

  const wave2 = document.createElementNS(SVG_NS, "circle");
  wave2.setAttribute("cx", String(cx)); wave2.setAttribute("cy", String(cy));
  wave2.setAttribute("r", "0"); wave2.setAttribute("fill", "none");
  wave2.setAttribute("stroke", "#FFFFFF"); wave2.setAttribute("stroke-width", "1.5");
  wave2.setAttribute("opacity", "0");
  group.appendChild(wave2);

  const sparks: { angle: number; phase: number; speed: number; size: number; el: SVGCircleElement }[] = [];
  const count = 32;
  for (let i = 0; i < count; i++) {
    const seed = i * 127.1 + 311.7;
    const rnd = (x: number) => { const v = Math.sin(x) * 43758.5453; return v - Math.floor(v); };
    const spark = document.createElementNS(SVG_NS, "circle");
    spark.setAttribute("r", "0");
    spark.setAttribute("fill", i % 4 === 0 ? "#FFFFFF" : color);
    group.appendChild(spark);
    sparks.push({ angle: (i / count) * Math.PI * 2, phase: rnd(seed) * 0.8, speed: 0.85 + rnd(seed + 1) * 0.3, size: 1.2 + rnd(seed + 2) * 2, el: spark });
  }

  let raf = 0, start = 0, destroyed = false;
  const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
  const run = (now: number) => {
    if (destroyed) return;
    if (!start) start = now;
    const t = Math.min(1, (now - start) / duration);
    const progress = easeOut(t);
    const r = radius * progress;
    wave.setAttribute("r", String(r));
    wave.setAttribute("opacity", String(Math.max(0, 1 - t * 1.15)));
    const t2 = Math.max(0, Math.min(1, (t - 0.12) / 0.88));
    wave2.setAttribute("r", String(radius * easeOut(t2)));
    wave2.setAttribute("opacity", String(t < 0.12 ? 0 : (1 - t) * 0.65));
    const pulse = Math.sin(Math.min(1, t * 5) * Math.PI);
    halo.setAttribute("r", String(8 + progress * 18));
    halo.setAttribute("opacity", String(Math.max(0, pulse * 0.55)));
    const fade = Math.max(0, 1 - t * 1.5);
    for (const s of sparks) {
      const pp = Math.min(1, Math.max(0, (t - s.phase * 0.15) * 1.1));
      const angle = s.angle + Math.sin(now / 250 + s.phase * 8) * 0.035;
      const distance = radius * pp * s.speed;
      s.el.setAttribute("cx", String(cx + Math.cos(angle) * distance));
      s.el.setAttribute("cy", String(cy + Math.sin(angle) * distance));
      const opacity = fade * Math.min(1, pp * 5);
      s.el.setAttribute("opacity", String(opacity));
      s.el.setAttribute("r", String(s.size * (0.5 + opacity * 0.5)));
    }
    if (t < 1) raf = requestAnimationFrame(run);
    else destroy();
  };
  const destroy = () => { if (destroyed) return; destroyed = true; cancelAnimationFrame(raf); group.remove(); };
  raf = requestAnimationFrame(run);
  return destroy;
}

// --- Absorción CSS con delay por distancia ---
function animateFusionMunicipalities(
  muns: number[],
  getDistance: (i: number) => number,
  paintFn: (i: number) => void,
  getElement: (i: number) => SVGElement | undefined,
  speed: number
) {
  const ids = [...new Set(muns)];
  const maxDistance = Math.max(1, ...ids.map(getDistance));
  const cascadeDuration = 850 / speed;
  const popDuration = 440 / speed;
  const colorDuration = 520 / speed;
  requestAnimationFrame(() => {
    for (const id of ids) {
      const el = getElement(id);
      if (!el) continue;
      const delay = Math.round((getDistance(id) / maxDistance) * cascadeDuration);
      el.style.setProperty("--fusion-delay", `${delay}ms`);
      el.style.setProperty("--fusion-pop-duration", `${popDuration}ms`);
      el.style.setProperty("--fusion-color-duration", `${colorDuration}ms`);
      el.classList.remove("fusion-pop");
      el.classList.add("fusion-pop");
      paintFn(id);
    }
  });
}

// --- Imagen única del imperio (clip-path de unión) ---
function refreshImp(id: number) {
  if (!G.E.has(id) || G.E.get(id)!.m.size <= 1) { removeImp(id); return; }
  let cp = document.getElementById("clip-" + id) as SVGClipPathElement | null;
  if (!cp) { cp = document.createElementNS(SVG_NS, "clipPath"); cp.id = "clip-" + id; defs.appendChild(cp); }
  cp.innerHTML = [...G.E.get(id)!.m].map(i => `<path d="${M[i][3]}"/>`).join("");
  let img = document.getElementById("imp-" + id) as SVGImageElement | null;
  const e = G.E.get(id)!;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  e.m.forEach(i => { x0 = Math.min(x0, M[i][4]); y0 = Math.min(y0, M[i][5]); x1 = Math.max(x1, M[i][4]); y1 = Math.max(y1, M[i][5]); });
  const b = { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
  if (!img) { img = document.createElementNS(SVG_NS, "image"); img.id = "imp-" + id; impLayer.appendChild(img); }
  img.setAttribute("href", "escudo.png");
  img.setAttribute("x", String(b.x)); img.setAttribute("y", String(b.y));
  img.setAttribute("width", String(b.w)); img.setAttribute("height", String(b.h));
  img.setAttribute("clip-path", "url(#clip-" + id + ")");
  img.setAttribute("preserveAspectRatio", "xMidYMid slice");
  img.setAttribute("opacity", ".9");
}
function removeImp(id: number) {
  document.getElementById("imp-" + id)?.remove();
  document.getElementById("clip-" + id)?.remove();
}

// --- Bloque en battle() (post-combate) ---
// const speed = Math.max(0.25, SIM.speed);
// const duration = 1700 / speed;
// const lx = M[lo][4], ly = M[lo][5];
// let rEnd = 0; for (const i of mv) rEnd = Math.max(rEnd, Math.hypot(M[i][4]-lx, M[i][5]-ly)); rEnd = rEnd*1.06+2;
// const winnerColor = col(w);
// const destroyEffects = createFusionEffects(svg as SVGSVGElement, lx, ly, rEnd, winnerColor, duration);
// const dist = (i: number) => Math.hypot(M[i][4]-M[w][4], M[i][5]-M[w][5]);
// animateFusionMunicipalities([...mv, ...old], dist, paint, i => P[i], speed);
// refreshImp(w); removeImp(lo);
// T(() => { frame([...G.S]); saveSimState(); if (SIM.auto) loop(); else msg(G.last + ctl() + nxt()); }, 2000);

// --- CSS ---
// .fusion-pop { transform-box: fill-box; transform-origin: center;
//   animation: fusion-absorb var(--fusion-pop-duration,440ms) cubic-bezier(.16,1,.3,1) both;
//   transition: fill var(--fusion-color-duration,520ms) ease;
//   transition-delay: var(--fusion-delay,0ms); }
// @keyframes fusion-absorb { 0%{transform:scale(.94);opacity:.78} 55%{transform:scale(1.025);opacity:1} 100%{transform:scale(1);opacity:1} }
// @media (prefers-reduced-motion: reduce) { .fusion-pop { animation:none; transition:none; } }
