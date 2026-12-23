import { G } from "./store";
import { rankPrev } from "./ranking";
import type { Empire } from "./types";

export interface Snap {
  E: [number, { m: number[]; pop: number }][];
  ow: Record<number, number>;
  round: number;
  last: string;
  doblePos: number;
  dobleConquista: boolean;
  rank: Map<number, { pos: number; size: number }> | null;
  col: [number, number][];
  a?: number;
  d?: number;
}

export function createSnap(
  doblePos: number,
  dobleConquista: boolean,
  colIdx: ReadonlyMap<number, number>,
): Snap {
  return {
    E: [...G.E.entries()].map(([id, e]) => [id, { m: [...e.m], pop: e.pop }] as [number, { m: number[]; pop: number }]),
    ow: { ...G.ow },
    round: G.round,
    last: G.last,
    doblePos,
    dobleConquista,
    rank: rankPrev ? new Map(rankPrev) : null,
    col: [...colIdx.entries()],
  };
}

export function updateRedoButtons(snapDraw: Snap | null, snapBat: Snap | null) {
  const d = document.getElementById("rd-draw") as HTMLButtonElement | null;
  const b = document.getElementById("rd-bat") as HTMLButtonElement | null;
  if (d) d.disabled = !snapDraw;
  if (b) b.disabled = !snapBat;
}

export function applySnapToGame(sn: Snap, colIdx: Map<number, number>) {
  G.E = new Map(sn.E.map(([id, e]) => [id, { m: new Set(e.m), pop: e.pop }] as [number, Empire]));
  G.ow = { ...sn.ow };
  G.round = sn.round;
  G.last = sn.last;
  G.over = 0;
  colIdx.clear();
  sn.col.forEach(([k, v]) => colIdx.set(k, v));
}
