export type SavedEmpire = [id: number, { m: number[]; pop: number }];

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const isEmpire = (v: unknown): v is { m: number[]; pop: number } =>
  isObject(v) && Array.isArray(v.m) && typeof v.pop === "number" && Number.isFinite(v.pop);

const inRange = (i: unknown, limit: number): i is number =>
  typeof i === "number" && Number.isInteger(i) && i >= 0 && i < limit;

export function validState(st: unknown, limit: number): boolean {
  if (!isObject(st)) return false;
  const { seed, round, S, ow, E } = st;
  if (typeof seed !== "number" || !Number.isFinite(seed)) return false;
  if (typeof round !== "number" || !Number.isInteger(round) || round < 0) return false;
  if (!Array.isArray(S) || S.length === 0) return false;
  if (!inRangeBound(S, limit)) return false;
  if (!isObject(ow)) return false;
  if (!Array.isArray(E) || E.length === 0) return false;

  const scope = new Set(S);
  const capitals = new Set<number>();
  const occupied = new Set<number>();
  for (const entry of E) {
    if (!Array.isArray(entry)) return false;
    if (!inRange(entry[0], limit)) return false;
    const id = entry[0];
    if (capitals.has(id)) return false;
    const empire = entry[1];
    if (!isEmpire(empire) || empire.m.length === 0 || !empire.m.every(i => inRange(i, limit))) return false;
    capitals.add(id);
    for (const i of empire.m) {
      if (occupied.has(i)) return false;
      occupied.add(i);
      if (ow[String(i)] !== id) return false;
    }
  }
  if (occupied.size !== S.length) return false;
  for (const i of S) if (!occupied.has(i)) return false;
  for (const id of capitals) if (!scope.has(id)) return false;
  for (const key of Object.keys(ow)) {
    const i = Number(key);
    if (String(i) !== key || !inRange(i, limit) || !scope.has(i)) return false;
  }
  return true;
}

const inRangeBound = (S: unknown[], limit: number): boolean => S.every(i => inRange(i, limit));

export function validLibreState(st: unknown, limit: number): boolean {
  if (!validState(st, limit) || !isObject(st)) return false;
  const { lives, playerId, E } = st as { lives: unknown; playerId: unknown; E: SavedEmpire[] };
  if (typeof lives !== "number" || !Number.isInteger(lives) || lives < 0) return false;
  if (playerId === null) return false;
  if (!inRange(playerId, limit)) return false;
  return E.some(([id]) => id === playerId);
}