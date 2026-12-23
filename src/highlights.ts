import { G } from "./store";
import { dimHex, tint } from "./colors";
import type { Arc } from "./geo";
import type { Muni } from "./types";

export type BKind = "atk" | "def";

export interface BFocus {
  atk: number | null;
  def: number | null;
  cands: Set<number>;
  spin: { kind: BKind; id: number } | null;
  spinMuni: number | null;
  munis: Set<number>;
  outline: boolean;
}

export interface HighlightDeps {
  M: () => Muni[];
  P: () => SVGPathElement[];
  arcs: () => Arc[];
  owner: (i: number) => number | null;
  col: (id: number) => string;
  paint: (i: number) => void;
  setEmblemFocus: (fn: ((id: number) => boolean) | null) => void;
  clearContact: () => void;
  highlightGroup: SVGGElement;
  borderGroup: SVGGElement;
}

let d: HighlightDeps;
export const initHighlights = (deps: HighlightDeps) => { d = deps; };

const BF0 = (): BFocus => ({ atk: null, def: null, cands: new Set(), spin: null, spinMuni: null, munis: new Set(), outline: true });
let BF = BF0();
const outlineId = (k: BKind) => (BF.spin && BF.spin.kind === k ? BF.spin.id : BF[k]);

let hlBorderCache: Map<number, string> | null = null;
const hlNodeCache = new Map<string, { clip: SVGClipPathElement; group: SVGGElement }>();
const hlRenderedId: { atk: number | null; def: number | null } = { atk: null, def: null };
const hlAtkLayer = document.createElementNS("http://www.w3.org/2000/svg", "g");
const hlDefLayer = document.createElementNS("http://www.w3.org/2000/svg", "g");
const hlMuniLayer = document.createElementNS("http://www.w3.org/2000/svg", "g");

export function clearHighlightCache() {
  hlBorderCache = null;
  hlNodeCache.clear();
  hlRenderedId.atk = null;
  hlRenderedId.def = null;
}

function ensureHighlightLayers() {
  if (hlAtkLayer.parentNode !== d.highlightGroup) d.highlightGroup.appendChild(hlAtkLayer);
  if (hlDefLayer.parentNode !== d.highlightGroup) d.highlightGroup.appendChild(hlDefLayer);
  if (hlMuniLayer.parentNode !== d.highlightGroup) d.highlightGroup.appendChild(hlMuniLayer);
}

function getOuterBorderD(id: number): string {
  if (!hlBorderCache) {
    const byOwner = new Map<number, string[]>();
    const push = (oid: number, pathD: string) => {
      let arr = byOwner.get(oid);
      if (!arr) { arr = []; byOwner.set(oid, arr); }
      arr.push(pathD);
    };
    const arcs = d.arcs();
    for (let i = 0; i < arcs.length; i++) {
      const a = arcs[i], x = d.owner(a.a);
      if (a.b === null) { if (x !== null) push(x, a.d); continue; }
      const y = d.owner(a.b);
      if (x === y) continue;
      if (x !== null) push(x, a.d);
      if (y !== null) push(y, a.d);
    }
    hlBorderCache = new Map();
    byOwner.forEach((parts, oid) => hlBorderCache!.set(oid, parts.join("")));
  }
  return hlBorderCache.get(id) || "";
}

function getHighlightEntry(kind: BKind, id: number): { clip: SVGClipPathElement; group: SVGGElement } | null {
  const key = `${kind}:${id}`, cached = hlNodeCache.get(key);
  if (cached) return cached;
  const pathD = getOuterBorderD(id);
  if (!pathD) return null;
  const cid = `hlc-${kind}-${id}`, NS_ = "http://www.w3.org/2000/svg";
  const clip = document.createElementNS(NS_, "clipPath");
  clip.setAttribute("id", cid);
  const M = d.M();
  (G.E.get(id)?.m || new Set<number>([id])).forEach(i => {
    const q = document.createElementNS(NS_, "path");
    q.setAttribute("d", M[i][3]);
    clip.appendChild(q);
  });
  const group = document.createElementNS(NS_, "g");
  group.setAttribute("clip-path", `url(#${cid})`);
  const p = document.createElementNS(NS_, "path");
  p.setAttribute("d", pathD);
  p.style.fill = "none";
  p.style.stroke = `var(--hl-${kind})`;
  p.style.strokeWidth = "var(--hl-width)";
  p.style.filter = "var(--hl-filter)";
  p.style.transition = "none";
  p.setAttribute("vector-effect", "non-scaling-stroke");
  p.setAttribute("stroke-linecap", "round");
  p.setAttribute("stroke-linejoin", "round");
  group.appendChild(p);
  const entry = { clip, group };
  hlNodeCache.set(key, entry);
  return entry;
}

function renderHighlightKind(kind: BKind) {
  const layer = kind === "atk" ? hlAtkLayer : hlDefLayer;
  const id = BF.outline ? outlineId(kind) : null;
  if (hlRenderedId[kind] === id && (id === null || layer.childNodes.length > 0)) return;
  hlRenderedId[kind] = id;
  if (id === null) { layer.replaceChildren(); return; }
  const entry = getHighlightEntry(kind, id);
  if (entry) layer.replaceChildren(entry.clip, entry.group);
  else layer.replaceChildren();
}

function renderMuniOutline(id: number, color: string, width: string) {
  const NS_ = "http://www.w3.org/2000/svg";
  const p = document.createElementNS(NS_, "path");
  p.setAttribute("d", d.M()[id][3]);
  p.style.fill = "none";
  p.style.stroke = color;
  p.style.strokeWidth = width;
  p.style.filter = "drop-shadow(0 0 6px currentColor)";
  p.style.transition = "none";
  p.setAttribute("vector-effect", "non-scaling-stroke");
  p.setAttribute("stroke-linecap", "round");
  p.setAttribute("stroke-linejoin", "round");
  hlMuniLayer.appendChild(p);
}

export function renderHighlights(onlyKind?: BKind) {
  ensureHighlightLayers();
  if (!BF.outline) {
    if (hlRenderedId.atk !== null || hlAtkLayer.childNodes.length) hlAtkLayer.replaceChildren();
    if (hlRenderedId.def !== null || hlDefLayer.childNodes.length) hlDefLayer.replaceChildren();
    hlRenderedId.atk = hlRenderedId.def = null;
    hlMuniLayer.replaceChildren();
    return;
  }
  if (onlyKind) renderHighlightKind(onlyKind);
  else { renderHighlightKind("atk"); renderHighlightKind("def"); }
  if (BF.spinMuni !== null) {
    hlMuniLayer.replaceChildren();
    renderMuniOutline(BF.spinMuni, "#fff", "4px");
  } else if (hlMuniLayer.childNodes.length) {
    hlMuniLayer.replaceChildren();
  }
}

export function getBattleFocusIds(): number[] {
  return [BF.atk, BF.def, ...BF.cands].filter((x): x is number => x !== null);
}

export function resetBattleFocusState() {
  BF = BF0();
}

export function focusKeep(): Set<number> | null {
  if (BF.atk === null && BF.def === null && BF.cands.size === 0 && BF.spin === null && BF.spinMuni === null && BF.munis.size === 0) return null;
  const k = new Set<number>(BF.cands);
  if (BF.atk !== null) k.add(BF.atk);
  if (BF.def !== null) k.add(BF.def);
  if (BF.spin) k.add(BF.spin.id);
  for (const i of BF.munis) { const o = G.ow[i]; if (o !== null && o !== undefined) k.add(o); }
  return k;
}

export function dimBorders(keep: Set<number> | null) {
  (Array.from(d.borderGroup.querySelectorAll("path")) as SVGPathElement[]).forEach(p => {
    const off = keep !== null && !keep.has(Number(p.dataset.id));
    p.classList.toggle("bdim", off);
    if (keep !== null && !off) d.borderGroup.appendChild(p);
  });
}

function setFocus(a: number | null, defId: number | null, extra: number[] = [], keepMunis: Set<number> | null = null) {
  const ex = new Set(extra);
  const keepIds = new Set<number>(ex);
  if (a !== null) keepIds.add(a);
  if (defId !== null) keepIds.add(defId);
  const munis = keepMunis && keepMunis.size > 0 ? keepMunis : null;
  const P = d.P();

  if (a === null && munis === null) {
    P.forEach((p, i) => {
      if (p.classList.contains("dim")) {
        p.classList.remove("dim");
        if (G && G.S.has(i) && G.E.get(G.ow[i])) d.paint(i);
      }
    });
  } else {
    G.S.forEach(i => {
      const o = G.ow[i];
      const keep = (a !== null && o === a) || (defId !== null && o === defId) || ex.has(o) || (munis !== null && munis.has(i));
      const dim = o !== null && !keep;
      const p = P[i];
      p.classList.toggle("dim", dim);
      if (G.E.get(o)) {
        const c = d.col(o);
        tint(p, dim ? dimHex(c) : c);
      }
    });
  }

  const keepEmpires = new Set(keepIds);
  if (munis) for (const i of munis) { const o = G.ow[i]; if (o !== null && o !== undefined) keepEmpires.add(o); }
  d.setEmblemFocus(keepEmpires.size > 0 ? (id => keepEmpires.has(id)) : null);
}

function applyFocus() {
  const keep = focusKeep();
  if (keep === null) setFocus(null, null);
  else setFocus(BF.atk, BF.def, [...BF.cands, BF.spin?.id].filter((x): x is number => x !== null), BF.munis);
  dimBorders(keep);
}

export function setBattleFocus(f: { atk?: number | null; def?: number | null; cands?: Iterable<number>; munis?: Iterable<number>; spinMuni?: number | null; outline?: boolean } | null) {
  BF = BF0();
  if (f) {
    BF.atk = f.atk ?? null;
    BF.def = f.def ?? null;
    BF.cands = new Set(f.cands ?? []);
    BF.munis = new Set(f.munis ?? []);
    BF.spinMuni = f.spinMuni ?? null;
    BF.outline = f.outline ?? true;
  }
  renderHighlights();
  applyFocus();
}

export function spinFocus(kind: BKind, id: number) {
  BF.spin = { kind, id };
  BF.spinMuni = null;
  renderHighlights(kind);
}

export function spinMuniFocus(id: number) {
  BF.spin = null;
  BF.spinMuni = id;
  renderHighlights();
}

export function clearBattleFocus() {
  setBattleFocus(null);
  d.clearContact();
}
