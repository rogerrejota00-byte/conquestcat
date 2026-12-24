export const PAL=["#e4572e","#f3a712","#8fc54a","#2e9e6b","#1fb5ad","#3a86ff","#5e60ce","#9b5de5","#d65db1","#ff7a9a","#a1785f","#4cc9f0","#b5179e","#6a994e","#f4845f","#8b9bb4"];
/** Mezcla el color del imperio con el fondo oscuro (~28 % color, 72 % fondo). */
export function dimHex(h: string): string {
 const n = parseInt(h.slice(1), 16),
       r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255,
       s = 0.03, k = 0.27;   // incluye el atenuado que antes añadía un filtro CSS por municipio
 const c = [
  (0.213 + 0.787 * s) * r + (0.715 - 0.715 * s) * g + (0.072 - 0.072 * s) * b,
  (0.213 - 0.213 * s) * r + (0.715 + 0.285 * s) * g + (0.072 - 0.072 * s) * b,
  (0.213 - 0.213 * s) * r + (0.715 - 0.715 * s) * g + (0.072 + 0.928 * s) * b
 ].map(v => Math.max(0, Math.min(255, Math.round(v * k))));
 return "#" + c.map(v => v.toString(16).padStart(2, "0")).join("");
}

/** Solo toca fill y stroke (color); nunca strokeWidth ni nada de las fronteras. */
export function tint(p: SVGElement, c: string) {
 p.style.fill = c;
 p.style.stroke = c;
}

