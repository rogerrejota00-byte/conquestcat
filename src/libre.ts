export interface LibreEmpire {
  readonly m: ReadonlySet<number>;
}

export interface LibreState {
  readonly S: ReadonlySet<number>;
  readonly ow: Readonly<Record<number, number>>;
  readonly E: ReadonlyMap<number, LibreEmpire>;
  readonly playerId?: number | null;
}

export function getAttackableNeighbors(
  state: LibreState,
  neighborsOf: (index: number) => readonly number[],
  playerId: number | null | undefined,
): number[] {
  const result: number[] = [];
  if (playerId == null) return result;
  const player = state.E.get(playerId);
  if (!player) return result;
  player.m.forEach((i) => {
    neighborsOf(i).forEach((j) => {
      const owner = state.ow[j];
      if (owner === undefined || owner === playerId || !state.S.has(j)) return;
      if (!result.includes(owner)) result.push(owner);
    });
  });
  return result;
}

export function libreFollowIds(
  state: LibreState,
  neighborsOf: (index: number) => readonly number[],
): number[] {
  const playerId = state.playerId;
  if (playerId == null) return [];
  const player = state.E.get(playerId);
  if (!player) return [];
  const targets = getAttackableNeighbors(state, neighborsOf, playerId);
  const targetMunicipalities = targets.flatMap((id) => {
    const members = state.E.get(id)?.m;
    return members ? [...members] : [];
  });
  return [...new Set([...player.m, ...targetMunicipalities])];
}

export interface LibreBattleResolutionInput {
  readonly libreOver: boolean;
  readonly empireCount: number;
  readonly hasPlayer: boolean;
  readonly lives: number | undefined;
  readonly won: boolean;
}

export type LibreBattleResult =
  | { kind: "alreadyOver" }
  | { kind: "victory" }
  | { kind: "win" }
  | { kind: "lose"; lives: number }
  | { kind: "gameOver"; lives: number };

export function isLibreVictory(empireCount: number, hasPlayer: boolean): boolean {
  return empireCount <= 1 && hasPlayer;
}

export function resolveLibreBattleResult(
  input: LibreBattleResolutionInput,
): LibreBattleResult {
  if (input.libreOver) return { kind: "alreadyOver" };
  if (isLibreVictory(input.empireCount, input.hasPlayer)) return { kind: "victory" };
  if (input.won) return { kind: "win" };
  const lives = (input.lives ?? 5) - 1;
  return lives <= 0 ? { kind: "gameOver", lives } : { kind: "lose", lives };
}

export interface LibreBattleDecisionInput {
  readonly playerId: number;
  readonly winner: number;
  readonly loser: number;
  readonly empireCountAfter: number;
  readonly playerExistsAfter: boolean;
  readonly lives: number;
  readonly alreadyOver: boolean;
}

export type LibreBattleDecision =
  | { kind: "alreadyOver" }
  | { kind: "victory" }
  | { kind: "win" }
  | { kind: "lose"; lives: number }
  | { kind: "gameOver"; lives: number }
  | { kind: "uninvolved" }
  | { kind: "invalid" };

const isLibreBattleId = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

export function resolveLibreBattleDecision(
  input: LibreBattleDecisionInput,
): LibreBattleDecision {
  const { playerId, winner, loser, empireCountAfter, playerExistsAfter, lives, alreadyOver } =
    input;

  if (alreadyOver === true) return { kind: "alreadyOver" };
  if (playerExistsAfter === true && empireCountAfter === 1) return { kind: "victory" };

  if (
    typeof alreadyOver !== "boolean" ||
    typeof playerExistsAfter !== "boolean" ||
    !isLibreBattleId(playerId) ||
    !isLibreBattleId(winner) ||
    !isLibreBattleId(loser) ||
    winner === loser ||
    !Number.isInteger(lives) ||
    lives <= 0 ||
    !Number.isInteger(empireCountAfter) ||
    empireCountAfter < 1
  ) {
    return { kind: "invalid" };
  }

  const playerInvolved = winner === playerId || loser === playerId;
  const playerWon = winner === playerId;
  const playerLost = loser === playerId;

  if (!playerExistsAfter && loser !== playerId) return { kind: "invalid" };
  if (playerExistsAfter && !playerInvolved && empireCountAfter < 2) return { kind: "invalid" };

  if (!playerInvolved) return { kind: "uninvolved" };

  if (playerLost) {
    const remaining = lives - 1;
    return remaining <= 0 ? { kind: "gameOver", lives: remaining } : { kind: "lose", lives: remaining };
  }

  if (playerWon) return { kind: "win" };

  return { kind: "invalid" };
}