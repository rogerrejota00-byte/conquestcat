import { validState, type SavedEmpire } from "./state.ts";

export interface ParseSimContext {
  unitMode: "m" | "c" | "p";
  unitPlural: string;
  M: ReadonlyArray<readonly [string, unknown, number, ...unknown[]]>;
  byCodi: ReadonlyMap<string, number>;
  byName: ReadonlyMap<string, number>;
  byC: Readonly<Record<string, number[]>>;
}

export interface ParsedSimState {
  seed: number;
  ep: string;
  c: string;
  round: number;
  S: number[];
  ow: Record<number, number>;
  E: SavedEmpire[];
}

function resolveUnitIdx(x: unknown, ctx: ParseSimContext): number {
  const k = String(x ?? "").trim();
  const i = ctx.byCodi.get(k) ?? ctx.byName.get(k.toLowerCase());
  if (i === undefined) {
    throw new Error((ctx.unitMode === "c" ? "Comarca desconeguda: " : "Municipi desconegut: ") + k);
  }
  return i;
}

/**
 * Converteix qualsevol format acceptat (simple v2, antic intern o 'conquestcat-simulation')
 * a l'estat intern de simulació.
 */
export function parseSimState(j: unknown, ctx: ParseSimContext): ParsedSimState {
  if (!j || typeof j !== "object") throw new Error("bad");
  const obj = j as Record<string, any>;
  if (obj.unitat && obj.unitat !== ctx.unitPlural) {
    throw new Error("Aquest fitxer és de " + obj.unitat + ", no de " + ctx.unitPlural);
  }
  if (Array.isArray(obj.E) && Array.isArray(obj.S)) {
    if (!validState(obj, ctx.M.length)) throw new Error("bad");
    return obj as ParsedSimState;
  }

  let raw: { cap: unknown; pop?: unknown; m: unknown[] }[];
  const fac = obj.game?.save?.engine?.factions;
  if (Array.isArray(fac)) {
    raw = fac
      .filter((f: any) => f?.territories?.length)
      .map((f: any) => ({ cap: f.capitalId, pop: f.population, m: f.territories }));
  } else if (Array.isArray(obj.imperis)) {
    raw = obj.imperis.map((x: any) => ({
      cap: x.capital,
      pop: x.habitants,
      m: x.municipis ?? x.comarques,
    }));
  } else {
    throw new Error("bad");
  }

  const c = ctx.unitMode !== "m" ? "" : typeof obj.comarca === "string" && ctx.byC[obj.comarca] ? obj.comarca : "";
  const S = c ? ctx.byC[c] : ctx.M.map((_, i) => i);
  const inS = new Set<number>(S);
  const ow: Record<number, number> = {};
  const E: SavedEmpire[] = [];

  for (const x of raw) {
    if (!Array.isArray(x.m) || !x.m.length) throw new Error("Imperi sense " + ctx.unitPlural);
    const m = [...new Set(x.m.map(u => resolveUnitIdx(u, ctx)))];
    for (const i of m) {
      if (!inS.has(i)) throw new Error(ctx.M[i][0] + " no és dins l'àmbit (" + (c || "Catalunya") + ")");
      if (i in ow) throw new Error(ctx.M[i][0] + " surt en dos imperis");
    }
    let cap = x.cap != null && x.cap !== "" ? resolveUnitIdx(x.cap, ctx) : m[0];
    if (!m.includes(cap)) cap = m[0];
    const sum = m.reduce((t, i) => t + ctx.M[i][2], 0);
    const h = Number(x.pop);
    m.forEach(i => { ow[i] = cap; });
    E.push([cap, { m, pop: Number.isFinite(h) && h > 0 ? Math.round(h) : sum }]);
  }

  const seen = new Set(Object.keys(ow).map(Number));
  S.forEach(i => {
    if (!seen.has(i)) {
      ow[i] = i;
      E.push([i, { m: [i], pop: ctx.M[i][2] }]);
    }
  });

  const seed = Number.isFinite(+obj.llavor) && obj.llavor !== null && obj.llavor !== ""
    ? +obj.llavor
    : Math.floor(Math.random() * 1e9);
  const round = Number.isInteger(obj.batalla) && obj.batalla >= 0
    ? obj.batalla
    : Number.isInteger(obj.game?.save?.battles)
      ? obj.game.save.battles
      : 0;
  const cur = parseInt(obj.episodi, 10);
  const ep = cur > 0 ? String(Math.max(1, cur - Math.floor(round / 3))) : "";

  return { seed, ep, c, round, S, ow, E };
}