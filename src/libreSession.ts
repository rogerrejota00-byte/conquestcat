import { restoreState, type SavedState } from "./save.ts";
import { isLibreVictory } from "./libre.ts";

export interface LibreEmpire {
  m: Set<number>;
  pop: number;
}

export interface LibreSession {
  S: Set<number>;
  ow: Record<number, number>;
  E: Map<number, LibreEmpire>;
  lives: number;
  playerId: number;
  round: number;
}

export function createLibreSession({
  S,
  playerId,
  popOf,
  lives = 5,
}: {
  S: Set<number>;
  playerId: number;
  popOf: (index: number) => number;
  lives?: number;
}): LibreSession {
  const ow: Record<number, number> = {};
  const E = new Map<number, LibreEmpire>();
  for (const id of S) {
    ow[id] = id;
    E.set(id, { m: new Set([id]), pop: popOf(id) });
  }
  return { S, ow, E, lives, playerId, round: 0 };
}

export function restoreLibreSession(save: SavedState): LibreSession | null {
  const lives = save.lives;
  const playerId = save.playerId;
  if (lives === undefined || playerId == null) return null;
  const restored = restoreState(save);
  return {
    S: restored.S,
    ow: restored.ow,
    E: restored.E,
    lives,
    playerId,
    round: save.round,
  };
}

export function decideLibreContinue(session: LibreSession): "victory" | "gameOver" | "active" {
  if (isLibreVictory(session.E.size, session.E.has(session.playerId))) return "victory";
  if (session.lives <= 0) return "gameOver";
  return "active";
}