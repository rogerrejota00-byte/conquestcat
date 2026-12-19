/* Escudo predeterminado único (inicials + color propi): lo usan las tarjetas, la clasificación, la conquesta doble y,
   a través de FusionCtx.badge, el mapa (fusion.ts). Cambia aquí el diseño y cambia en todas partes. */
const cache = new Map<string, string>();
const hash = (s: string) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

export function badgeUrl(name: string): string {
  let u = cache.get(name);
  if (!u) {
    const ini = name.split(/[\s']+/).filter(w => /^\p{Lu}/u.test(w)).map(w => w[0]).join("").slice(0, 2) || name[0] || "?";
    const h = hash(name) % 360;
    const sv = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 76"><path d="M4 4h56v34c0 18-12 30-28 36C16 68 4 56 4 38z" fill="hsl(${h} 55% 38%)" stroke="#fff" stroke-width="3"/><text x="32" y="47" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="28" fill="#fff">${ini}</text></svg>`;
    u = "data:image/svg+xml;utf8," + encodeURIComponent(sv);
    cache.set(name, u);
  }
  return u;
}
