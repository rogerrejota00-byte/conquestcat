import test from "node:test";
import assert from "node:assert/strict";
import { validState, validLibreState } from "../src/state.ts";

const empire = (id, m, pop = 100) => [id, { m, pop }];

const state = (overrides = {}) => ({
  seed: 123,
  round: 0,
  S: [0, 1],
  ow: { 0: 0, 1: 0 },
  E: [empire(0, [0, 1])],
  ...overrides,
});

test("validState accepts a consistent state", () => {
  assert.equal(validState(state(), 5), true);
});

test("validState rejects non-objects", () => {
  for (const bad of [null, undefined, 0, "", "state", [], 42]) {
    assert.equal(validState(bad, 5), false);
  }
});

test("validState rejects missing or invalid seed/round", () => {
  assert.equal(validState(state({ seed: undefined }), 5), false);
  assert.equal(validState(state({ seed: NaN }), 5), false);
  assert.equal(validState(state({ seed: Infinity }), 5), false);
  assert.equal(validState(state({ seed: "123" }), 5), false);
  assert.equal(validState(state({ round: -1 }), 5), false);
  assert.equal(validState(state({ round: 1.5 }), 5), false);
  assert.equal(validState(state({ round: "0" }), 5), false);
});

test("validState rejects empty or out-of-range scopes", () => {
  assert.equal(validState(state({ S: [] }), 5), false);
  assert.equal(validState(state({ S: [0, 2] }), 2), false);
  assert.equal(validState(state({ S: [0, -1] }), 5), false);
  assert.equal(validState(state({ S: [0, 1.5] }), 5), false);
  assert.equal(validState(state({ S: [0, 0, 1] }), 5), false);
});

test("validState rejects inconsistent ownership", () => {
  assert.equal(validState(state({ ow: { 0: 0 } }), 5), false);
  assert.equal(validState(state({ ow: { 0: 0, 1: 1 } }), 5), false);
  assert.equal(validState(state({ ow: { 0: 0, 1: 0, 2: 2 } }), 5), false);
  assert.equal(validState(state({ E: [empire(0, [0]), empire(1, [1])] }), 5), false);
  assert.equal(validState(state({ E: [empire(2, [0]), empire(1, [1])], ow: { 0: 2, 1: 1 } }), 5), false);
  assert.equal(validState(state({ E: [empire(0, [0]), empire(0, [1])] }), 5), false);
});

test("validState rejects malformed empires", () => {
  assert.equal(validState(state({ E: [] }), 5), false);
  assert.equal(validState(state({ E: [empire(0, [])] }), 5), false);
  assert.equal(validState(state({ E: [empire(0, [0, 2])] }), 2), false);
  assert.equal(validState(state({ E: [empire(0, [0], NaN)] }), 5), false);
  assert.equal(validState(state({ E: [empire(0, [0], Infinity)] }), 5), false);
  assert.equal(validState(state({ E: [[0, { m: [0] }]] }), 5), false);
  assert.equal(validState(state({ E: [[0, null]] }), 5), false);
  assert.equal(validState(state({ E: [[0, { m: "0" }]] }), 5), false);
});

test("validLibreState accepts saved free games, including game-over states", () => {
  assert.equal(validLibreState(state({ lives: 3, playerId: 0 }), 5), true);
  assert.equal(validLibreState(state({ lives: 0, playerId: 0 }), 5), true);
});

test("validLibreState rejects invalid lives or missing/unknown player", () => {
  assert.equal(validLibreState(state({ lives: -1, playerId: 0 }), 5), false);
  assert.equal(validLibreState(state({ lives: 1.5, playerId: 0 }), 5), false);
  assert.equal(validLibreState(state({ lives: NaN, playerId: 0 }), 5), false);
  assert.equal(validLibreState(state({ lives: undefined, playerId: 0 }), 5), false);
  assert.equal(validLibreState(state({ lives: 3, playerId: null }), 5), false);
  assert.equal(validLibreState(state({ lives: 3, playerId: 5 }), 5), false);
  assert.equal(validLibreState(state({ lives: 3, playerId: -1 }), 5), false);
  assert.equal(validLibreState(state({ lives: 3, playerId: 1 }), 5), false);
  assert.equal(validLibreState(state({ lives: 3, playerId: "0" }), 5), false);
});

test("validLibreState rejects invalid base states", () => {
  assert.equal(validLibreState(state({ lives: 3, playerId: 0, S: [] }), 5), false);
  assert.equal(validLibreState(state({ lives: 3, playerId: 0, E: [] }), 5), false);
});