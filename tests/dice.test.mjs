import test from "node:test";
import assert from "node:assert/strict";
import { rollDie, rollBattleDice, shouldReroll, applyReroll, buildBounceSchedule } from "../src/dice-logic.ts";

test("rollDie devuelve valores entre 1 y 6", () => {
  assert.equal(rollDie(() => 0), 1);
  assert.equal(rollDie(() => 0.9999), 6);
});

test("rollBattleDice evita empates ponderados iniciales", () => {
  // Secuencia determinista que primero empata (3+3+3 = 9 vs 3+3+3 = 9) y luego desempata
  const seq = [0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.9, 0.9, 0.9, 0.0, 0.0, 0.0];
  let idx = 0;
  const rng = () => seq[idx++ % seq.length];
  const { ra, rb } = rollBattleDice(1, 1, rng);
  const sa = ra.reduce((a, b) => a + b, 0);
  const sb = rb.reduce((a, b) => a + b, 0);
  assert.notEqual(sa, sb);
  assert.equal(ra.length, 3);
  assert.equal(rb.length, 3);
});

test("shouldReroll detecta bando débil perdiendo", () => {
  assert.equal(shouldReroll(100, 3000, 5, 10, 1, 1), "atk");
  assert.equal(shouldReroll(3000, 100, 10, 5, 1, 1), "def");
  assert.equal(shouldReroll(100, 3000, 12, 10, 1, 1), null);
  assert.equal(shouldReroll(1000, 3000, 5, 10, 1, 1), null);
});

test("applyReroll solo sustituye el dado más bajo si mejora", () => {
  const rolls = [5, 2, 4];
  const worse = applyReroll(rolls, () => 0); // saca 1 < 2
  assert.equal(worse.minIdx, 1);
  assert.equal(worse.improved, false);
  assert.equal(worse.newValue, 2);
  assert.deepEqual(rolls, [5, 2, 4]);

  const better = applyReroll(rolls, () => 0.99); // saca 6 > 2
  assert.equal(better.minIdx, 1);
  assert.equal(better.improved, true);
  assert.equal(better.newValue, 6);
  assert.deepEqual(rolls, [5, 6, 4]);
});

test("buildBounceSchedule cubre exactamente la duración y desacelera con energía decreciente", () => {
  const schedule = buildBounceSchedule(1400, () => 0.5);
  assert.ok(schedule.length >= 6);
  assert.equal(schedule[0].at, 0);
  const last = schedule[schedule.length - 1];
  assert.ok(Math.abs(last.at + last.dur - 1400) < 1e-6);

  // Tiempos estrictamente crecientes y duraciones crecientes (desaceleración).
  for (let i = 1; i < schedule.length; i++) {
    assert.ok(schedule[i].at > schedule[i - 1].at);
    assert.ok(schedule[i].dur >= schedule[i - 1].dur - 1e-6);
    assert.ok(schedule[i].amp <= schedule[i - 1].amp + 1e-6);
  }
  assert.equal(schedule[0].axis, "x");
  assert.equal(schedule[1].axis, "y");
  assert.ok(schedule[0].amp > last.amp);
});

test("buildBounceSchedule respeta duración mínima y modo suspense", () => {
  const short = buildBounceSchedule(20, () => 0.5);
  assert.ok(short.length >= 1);
  const lastShort = short[short.length - 1];
  assert.ok(Math.abs(lastShort.at + lastShort.dur - 60) < 1e-6);

  const normal = buildBounceSchedule(1600, () => 0.5, false);
  const suspense = buildBounceSchedule(1600, () => 0.5, true);
  // En suspense el último rebote se alarga más que en una tirada normal.
  assert.ok(suspense[suspense.length - 1].dur > normal[normal.length - 1].dur);
});
