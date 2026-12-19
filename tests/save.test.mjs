import test from "node:test";
import assert from "node:assert/strict";
import { decodeSave, hasSave, makeSave, readSave, restoreState, SAVE_VERSION, writeSave } from "../src/save.ts";

const memoryStorage = (initial = {}) => {
  const data = new Map(Object.entries(initial));
  return {
    getItem: k => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: k => data.delete(k),
  };
};

const simSnapshot = (over = {}) => ({
  seed: 123,
  ep: "",
  c: "",
  round: 0,
  S: [0, 1],
  ow: { 0: 0, 1: 0 },
  E: [[0, { m: [0, 1], pop: 100 }]],
  ...over,
});

const libreSnapshot = (over = {}) => simSnapshot({ lives: 3, playerId: 0, ...over });

const validSim = (over = {}) => makeSave(simSnapshot(over), "sim");
const validLibre = (over = {}) => makeSave(libreSnapshot(over), "libre");

test("makeSave uses version 1 and keeps the simulation format free of libre fields", () => {
  const st = makeSave(simSnapshot(), "sim");
  assert.equal(st.v, SAVE_VERSION);
  assert.equal("lives" in st, false);
  assert.equal("playerId" in st, false);
  assert.equal(decodeSave(JSON.stringify(st), 5, "sim")?.seed, 123);
});

test("makeSave includes libre fields and accepts game-over lives 0", () => {
  const st = validLibre({ lives: 0 });
  assert.equal(st.lives, 0);
  assert.equal(st.playerId, 0);
  const back = decodeSave(JSON.stringify(st), 5, "libre");
  assert.ok(back);
  assert.equal(back.lives, 0);
  assert.equal(back.playerId, 0);
});

test("accepts legacy saves without version and simulation saves without libre fields", () => {
  const legacySim = { seed: 7, round: 2, S: [0, 1], ow: { 0: 0, 1: 0 }, E: [[0, { m: [0, 1], pop: 10 }]] };
  assert.ok(decodeSave(JSON.stringify(legacySim), 5, "sim"));
  const legacyLibre = { ...legacySim, lives: 1, playerId: 0 };
  assert.ok(decodeSave(JSON.stringify(legacyLibre), 5, "libre"));
});

test("rejects unknown versions", () => {
  assert.equal(decodeSave(JSON.stringify({ ...validSim(), v: 2 }), 5, "sim"), null);
  assert.equal(decodeSave(JSON.stringify({ ...validLibre(), v: 0 }), 5, "libre"), null);
});

test("rejects malformed JSON and non-objects", () => {
  assert.equal(decodeSave("{not json", 5, "sim"), null);
  assert.equal(decodeSave("[]", 5, "sim"), null);
  assert.equal(decodeSave("null", 5, "sim"), null);
  assert.equal(decodeSave('"x"', 5, "sim"), null);
});

test("rejects invalid simulation states", () => {
  const cases = [
    { E: [] },
    { E: [[0, { m: [0, 1], pop: 1 }], [1, { m: [1], pop: 1 }]] },
    { E: [[0, { m: [0], pop: 1 }]] },
    { ow: { 0: 0, 1: 0, 2: 2 } },
    { E: [[0, { m: [0], pop: 1 }], [0, { m: [1], pop: 1 }]] },
    { E: [[2, { m: [0], pop: 1 }], [1, { m: [1], pop: 1 }]], ow: { 0: 2, 1: 1 } },
  ];
  for (const over of cases) {
    assert.equal(decodeSave(JSON.stringify(validSim(over)), 5, "sim"), null, JSON.stringify(over));
  }
});

test("rejects invalid libre states", () => {
  const cases = [
    { lives: -1 },
    { lives: 1.5 },
    { lives: Number.NaN },
    { lives: undefined },
    { playerId: null },
    { playerId: 5 },
    { playerId: -1 },
    { playerId: 1.5 },
    { playerId: "0" },
    { playerId: 1 },
  ];
  for (const over of cases) {
    assert.equal(decodeSave(JSON.stringify(validLibre(over)), 5, "libre"), null, JSON.stringify(over));
  }
});

test("enforces the scope limit", () => {
  const st = validSim({ S: [0, 2], ow: { 0: 0, 2: 0 }, E: [[0, { m: [0, 2], pop: 1 }]] });
  assert.equal(decodeSave(JSON.stringify(st), 2, "sim"), null);
  assert.ok(decodeSave(JSON.stringify(st), 3, "sim"));
});

test("restoreState builds independent sets/maps from a valid save", () => {
  const st = validLibre({ lives: 2 });
  const r = restoreState(st);
  assert.equal(r.S.size, 2);
  assert.deepEqual(r.ow, { 0: 0, 1: 0 });
  assert.equal(r.E.size, 1);
  const entry = r.E.get(0);
  assert.ok(entry);
  assert.deepEqual([...entry.m], [0, 1]);
  assert.equal(entry.pop, 100);
  assert.notEqual(entry.m, st.E[0][1].m);
  entry.m.add(2);
  r.ow[2] = 0;
  assert.deepEqual(st.E[0][1].m, [0, 1]);
  assert.equal(st.ow[2], undefined);
});

test("readSave returns valid saves and removes invalid or malformed ones", () => {
  const good = memoryStorage({ cc_sim_state: JSON.stringify(validSim()) });
  const st = readSave(good, "cc_sim_state", 5, "sim");
  assert.ok(st);
  assert.equal(st.seed, 123);
  assert.notEqual(good.getItem("cc_sim_state"), null);

  const bad = memoryStorage({ cc_sim_state: JSON.stringify(validSim({ E: [] })) });
  assert.equal(readSave(bad, "cc_sim_state", 5, "sim"), null);
  assert.equal(bad.getItem("cc_sim_state"), null);

  const broken = memoryStorage({ cc_sim_state: "{bad" });
  assert.equal(readSave(broken, "cc_sim_state", 5, "sim"), null);
  assert.equal(broken.getItem("cc_sim_state"), null);

  assert.equal(readSave(memoryStorage(), "missing", 5, "sim"), null);
});

test("readSave enforces the save kind", () => {
  const storage = memoryStorage({ k: JSON.stringify(validSim()) });
  assert.equal(readSave(storage, "k", 5, "libre"), null);
  assert.equal(storage.getItem("k"), null);
});

test("writeSave roundtrips and reports storage failures", () => {
  const storage = memoryStorage();
  assert.equal(writeSave(storage, "k", validLibre()), true);
  const back = readSave(storage, "k", 5, "libre");
  assert.ok(back);
  assert.equal(back.lives, 3);

  const failing = {
    getItem: () => null,
    setItem: () => { throw new Error("quota"); },
    removeItem: () => {},
  };
  assert.equal(writeSave(failing, "k", validSim()), false);
});

test("hasSave detects presence and storage failures", () => {
  assert.equal(hasSave(memoryStorage({ k: "{}" }), "k"), true);
  assert.equal(hasSave(memoryStorage(), "k"), false);
  assert.equal(
    hasSave({ getItem: () => { throw new Error("denied"); }, setItem() {}, removeItem() {} }, "k"),
    false,
  );
});