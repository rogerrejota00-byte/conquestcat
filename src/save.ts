import { validLibreState, validState, type SavedEmpire } from "./state.ts";

export type { SavedEmpire } from "./state.ts";

export const SAVE_VERSION = 1;

export type SaveKind = "sim" | "libre";

export interface SaveSnapshot {
  seed: number;
  ep: string;
  c: string;
  round: number;
  S: number[];
  ow: Record<number, number>;
  E: SavedEmpire[];
  lives?: number;
  playerId?: number | null;
  doblePos?: number;
  stats?: { massacres: number; doubles: number };
}

export interface SavedState extends SaveSnapshot {
  v: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function makeSave(snapshot: SaveSnapshot, kind: SaveKind): SavedState {
  const base: SavedState = {
    v: SAVE_VERSION,
    seed: snapshot.seed,
    ep: snapshot.ep,
    c: snapshot.c,
    round: snapshot.round,
    S: snapshot.S,
    ow: snapshot.ow,
    E: snapshot.E,
  };
  if (kind === "sim" && typeof snapshot.doblePos === "number" && Number.isInteger(snapshot.doblePos) && snapshot.doblePos >= 0 && snapshot.doblePos < 3) {
    base.doblePos = snapshot.doblePos;
  }
  if (kind === "sim" && snapshot.stats && typeof snapshot.stats.massacres === "number" && typeof snapshot.stats.doubles === "number") {
    base.stats = { massacres: snapshot.stats.massacres, doubles: snapshot.stats.doubles };
  }
  return kind === "libre"
    ? { ...base, lives: snapshot.lives, playerId: snapshot.playerId }
    : base;
}

export function encodeSave(state: SavedState): string {
  return JSON.stringify(state);
}

export function parseSaved(value: unknown, limit: number, kind: SaveKind): SavedState | null {
  if (!value || typeof value !== "object") return null;
  const st = value as SavedState;
  if ((st.v ?? 1) !== SAVE_VERSION) return null;
  return kind === "libre"
    ? validLibreState(st, limit)
      ? st
      : null
    : validState(st, limit)
      ? st
      : null;
}

export function decodeSave(raw: string, limit: number, kind: SaveKind): SavedState | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  return parseSaved(value, limit, kind);
}

export function readSave(
  storage: StorageLike,
  key: string,
  limit: number,
  kind: SaveKind,
): SavedState | null {
  let raw: string | null;
  try {
    raw = storage.getItem(key);
  } catch {
    return null;
  }
  if (raw === null) return null;
  const st = decodeSave(raw, limit, kind);
  if (!st) {
    try {
      storage.removeItem(key);
    } catch {}
    return null;
  }
  return st;
}

export function writeSave(storage: StorageLike, key: string, state: SavedState): boolean {
  try {
    storage.setItem(key, encodeSave(state));
    return true;
  } catch {
    return false;
  }
}

export interface RestoredState {
  S: Set<number>;
  ow: Record<number, number>;
  E: Map<number, { m: Set<number>; pop: number }>;
}

export function restoreState(st: SavedState): RestoredState {
  return {
    S: new Set(st.S),
    ow: { ...st.ow },
    E: new Map(st.E.map(([id, e]) => [id, { m: new Set(e.m), pop: e.pop }])),
  };
}

export function hasSave(storage: StorageLike, key: string): boolean {
  try {
    return storage.getItem(key) !== null;
  } catch {
    return false;
  }
}