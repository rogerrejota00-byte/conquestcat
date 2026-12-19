import test from "node:test";
import assert from "node:assert/strict";
import { empMult } from "../src/multiplier.ts";

const m = (pop) => empMult({ pop });

test("todos los multiplicadores son múltiplos de 0,1", () => {
  const pops = [];
  for (let p = 0; p <= 20000; p++) pops.push(p);
  pops.push(20001, 25000, 38613, 38614, 50000, 100000, 200000, 1000000, 10000000, 1e9, Number.MAX_SAFE_INTEGER);
  for (const p of pops) {
    const v = m(p);
    assert.equal(v, Math.round(v * 10) / 10, `pop=${p}`);
  }
});

test("nunca supera el límite máximo actual (1.8)", () => {
  for (const p of [1000000, 10000000, 1e9, Number.MAX_SAFE_INTEGER]) {
    assert.equal(m(p), 1.8, `pop=${p}`);
  }
});

test("mantiene el límite inferior existente (1.0)", () => {
  for (const p of [0, 1, 100, 1999]) {
    assert.equal(m(p), 1.0, `pop=${p}`);
  }
});

test("poblaciones representativas producen los valores esperados", () => {
  assert.equal(m(16960), 1.3);
  assert.equal(m(32740), 1.4);
  assert.equal(m(2000), 1.0);
  assert.equal(m(200000), 1.7);
});

test("el redondeo funciona en los cambios de décima", () => {
  assert.equal(m(10358), 1.2);
  assert.equal(m(10359), 1.3);
  assert.equal(m(19999), 1.3);
  assert.equal(m(20000), 1.4);
  assert.equal(m(38613), 1.4);
  assert.equal(m(38614), 1.5);
});

test("el valor mostrado coincide exactamente con el utilizado en el cálculo", () => {
  for (const p of [16960, 32740, 20000, 2000, 200000]) {
    const v = m(p);
    const shown = v.toFixed(1);
    assert.equal(Number(shown), v, `pop=${p}`);
    assert.equal((8 * v).toFixed(1), (8 * Number(shown)).toFixed(1), `pop=${p}`);
  }
  assert.equal((8 * m(16960)).toFixed(1), "10.4");
  assert.equal((8 * m(32740)).toFixed(1), "11.2");
});

test("atacante y defensor usan el mismo criterio cuantizado", () => {
  const atk = m(16960);
  const def = m(32740);
  assert.equal(atk, 1.3);
  assert.equal(def, 1.4);
  assert.equal(8 * atk, 8 * Math.round(atk * 10) / 10);
  assert.equal(8 * def, 8 * Math.round(def * 10) / 10);
});