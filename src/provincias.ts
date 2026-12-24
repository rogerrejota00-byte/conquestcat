/* Simulación de provincias de España: datos y textos en castellano. */
import { computeArcs, type Arc } from "./geo";
import type { Muni } from "./types";

export interface Provincias { M: Muni[]; arcs: Arc[]; geo: boolean; flags: Record<string, string> }
let data: Provincias | null = null;
export const provincias = () => data;
export async function loadProvincias(): Promise<boolean> {
  if (data) return true;
  try {
    const r = await fetch(import.meta.env.BASE_URL + "provincias.json");
    const j = await r.json() as { m: Muni[]; flags: Record<string, string> };
    data = { M: j.m, arcs: computeArcs(j.m), geo: false, flags: j.flags };
    return true;
  } catch { return false; }
}

const ES: [string, string][] = [
  ["Conquesta Catalunya!", "¡España conquistada!"], ["Després de la batalla", "Tras la batalla"], ["Major imperi", "Mayor imperio"],
  ["Una altra vegada", "Otra vez"], ["Repeteix", "Repetir"], ["Següent", "Siguiente"], ["Segona", "Segunda"], ["Classificació", "Clasificación"],
  ["Nou líder", "Nuevo líder"], ["1 sol imperi", "1 solo imperio"], ["imperis", "imperios"], ["imperi", "imperio"], ["habitants", "habitantes"],
  ["batalles", "batallas"], ["Llesta", "Listo"], ["llavor", "semilla"], ["Empat", "Empate"], ["Atacant", "Atacante"], ["Atac", "Ataque"],
  ["guanya", "gana"], ["conquereix", "conquista"],
];
const RULES = ES.map(([a, b]) => [new RegExp(`(?<![\\p{L}])${a}(?![\\p{L}])`, "gu"), b] as const);
const es = (t: string) => RULES.reduce((s, [a, b]) => s.replace(a, b), t);

/** Traduce los nodos de texto del juego mientras `on()` sea cierto. */
export function watchTexts(on: () => boolean) {
  const run = (root: Node) => {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n: Node | null = root.nodeType === 3 ? root : w.nextNode(); n; n = w.nextNode()) {
      const t = es(n.nodeValue!); if (t !== n.nodeValue) n.nodeValue = t;
    }
  };
  const mo = new MutationObserver(list => { if (on()) for (const m of list) m.type === "characterData" ? run(m.target) : m.addedNodes.forEach(run); });
  for (const id of ["frame", "ctl"]) mo.observe(document.getElementById(id)!, { childList: true, subtree: true, characterData: true });
}
