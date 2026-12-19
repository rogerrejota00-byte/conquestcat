import test from "node:test";
import assert from "node:assert/strict";
import { cameraDelay, delayMs, pauseDelay, safeSpeed } from "../src/timing.ts";

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9);

test("safeSpeed rejects non-positive or non-finite speeds", () => {
  assert.equal(safeSpeed(1), 1);
  assert.equal(safeSpeed(3), 3);
  assert.equal(safeSpeed(10), 10);
  assert.equal(safeSpeed(0), 1);
  assert.equal(safeSpeed(-2), 1);
  assert.equal(safeSpeed(NaN), 1);
  assert.equal(safeSpeed(Infinity), 1);
});

test("delayMs scales every pause by the simulation speed", () => {
  assert.equal(delayMs(800, 1), 800);
  close(delayMs(800, 3), 800 / 3);
  assert.equal(delayMs(800, 10), 80);
  assert.equal(delayMs(0, 1), 0);
  assert.equal(delayMs(-100, 1), 0);
  assert.equal(delayMs(800, 0), 800);
  assert.equal(delayMs(800, NaN), 800);
});

test("pauseDelay prefers the reduced-motion fallback without scaling", () => {
  assert.equal(pauseDelay(1150, 10, false), 115);
  assert.equal(pauseDelay(1150, 10, true, 250), 250);
  assert.equal(pauseDelay(1350, 10, true, 600), 600);
  assert.equal(pauseDelay(650, 10, true, 0), 0);
});

test("cameraDelay removes camera motion under reduced motion and keeps a floor otherwise", () => {
  assert.equal(cameraDelay(850, 1, false), 850);
  assert.equal(cameraDelay(850, 10, false), 85);
  assert.equal(cameraDelay(100, 10, false), 10);
  assert.equal(cameraDelay(0, 10, false), 1);
  assert.equal(cameraDelay(850, 10, true), 0);
});