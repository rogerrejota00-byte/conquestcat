import { hasSave, readSave, type StorageLike, type SavedState } from "./save.ts";
import {
  decideLibreContinue,
  createLibreSession,
  restoreLibreSession,
  type LibreSession,
} from "./libreSession.ts";
import {
  resolveLibreBattleDecision,
  type LibreBattleDecision,
  type LibreBattleDecisionInput,
} from "./libre.ts";

export type LibreBattleEffect = LibreBattleDecision["kind"];

export interface LibreUniverse {
  readonly S: Set<number>;
  popOf(index: number): number;
}

export interface LibreCommitOptions {
  save: boolean;
  terminal?: "victory" | "gameOver";
}

export type LibreLoadResult =
  | { status: "valid"; save: SavedState }
  | { status: "missing" }
  | { status: "invalid" };

export function loadLibreSave(
  storage: StorageLike,
  key: string,
  limit: number,
): LibreLoadResult {
  if (!hasSave(storage, key)) return { status: "missing" };
  const save = readSave(storage, key, limit, "libre");
  return save ? { status: "valid", save } : { status: "invalid" };
}

export interface LibreContinueData {
  session: LibreSession;
  seed: number;
  ep: string;
}

export type LibreContinueResult =
  | { status: "missing" }
  | { status: "invalid" }
  | ({ status: "active" } & LibreContinueData)
  | ({ status: "victory" } & LibreContinueData)
  | ({ status: "gameOver" } & LibreContinueData);

export interface LibreRuntime {
  getUniverse(): LibreUniverse;
  load(): LibreLoadResult;
  setSession(session: LibreSession, options: LibreCommitOptions): void;
  patchState(
    next: { lives: number; over: boolean },
    options: LibreCommitOptions,
  ): void;
  snapshot(): { lives: number; over: boolean };
}

export interface LibreMode {
  start(playerId: number, initialLives?: number): LibreSession;
  continue(): boolean;
  continueResult(): LibreContinueResult;
  applyBattleResult(input: LibreBattleDecisionInput): LibreBattleEffect;
  isOver(): boolean;
}

export function createLibreMode(runtime: LibreRuntime): LibreMode {
  const loadContinue = (): LibreContinueResult => {
    const loaded = runtime.load();
    if (loaded.status === "missing") return { status: "missing" };
    if (loaded.status === "invalid") return { status: "invalid" };
    const session = restoreLibreSession(loaded.save);
    if (!session) return { status: "invalid" };
    const outcome = decideLibreContinue(session);
    runtime.setSession(session, {
      save: false,
      ...(outcome === "active" ? {} : { terminal: outcome }),
    });
    return { status: outcome, session, seed: loaded.save.seed, ep: loaded.save.ep };
  };

  const mode: LibreMode = {
    start(playerId, initialLives = 5) {
      const universe = runtime.getUniverse();
      const session = createLibreSession({
        S: universe.S,
        playerId,
        popOf: universe.popOf,
        lives: initialLives,
      });
      runtime.setSession(session, { save: false });
      return session;
    },

    continueResult() {
      return loadContinue();
    },

    continue() {
      return mode.continueResult().status === "active";
    },

    applyBattleResult(input) {
      const result = resolveLibreBattleDecision(input);
      switch (result.kind) {
        case "invalid":
        case "alreadyOver":
          return result.kind;
        case "victory":
          runtime.patchState(
            { lives: input.lives, over: true },
            { save: false, terminal: "victory" },
          );
          return "victory";
        case "gameOver":
          runtime.patchState(
            { lives: result.lives, over: true },
            { save: false, terminal: "gameOver" },
          );
          return "gameOver";
        case "win":
        case "uninvolved":
          runtime.patchState(
            { lives: input.lives, over: false },
            { save: true },
          );
          return result.kind;
        case "lose":
          runtime.patchState(
            { lives: result.lives, over: false },
            { save: true },
          );
          return "lose";
      }
    },

    isOver() {
      return runtime.snapshot().over;
    },
  };
  return mode;
}