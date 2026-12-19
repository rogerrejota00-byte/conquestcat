export const empMult = (e: { pop: number }): number =>
  Math.round((Math.min(1.8, tier(e.pop) + bonus(e.pop)) + Number.EPSILON) * 10) / 10;

const tier = (p: number): number =>
  Math.max(1, 1 + Math.min(0.8, Math.log10(Math.max(1, p) / 2000) * 0.2));

const bonus = (pop: number): number =>
  Math.max(0, Math.min(0.5, Math.log10(Math.max(1, pop) / 2000) * 0.15));