export type Muni = [name: string, comarca: string, pop: number, path: string, cx: number, cy: number, neighbors: number[], codi: string, icx: number, icy: number, ir: number];
export interface Data { m: Muni[]; w: number; h: number }
export interface Empire { m: Set<number>; pop: number }
export interface Game {
  mode: "s" | "l"; key: string;
  S: Set<number>; ow: Record<number, number>; E: Map<number, Empire>; round: number; last: string; txt: string; over: number;
  lives?: number;
  playerId?: number | null;
  libreOver?: boolean;
}
