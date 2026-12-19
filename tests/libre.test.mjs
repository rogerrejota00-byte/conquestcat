import test from "node:test";
import assert from "node:assert/strict";
import { getAttackableNeighbors, isLibreVictory, libreFollowIds, resolveLibreBattleResult, resolveLibreBattleDecision } from "../src/libre.ts";
import { createLibreSession, decideLibreContinue, restoreLibreSession } from "../src/libreSession.ts";
import { makeSave } from "../src/save.ts";

const makeState = (units, owners, empires, playerId = null) => ({
  S: new Set(units),
  ow: Object.fromEntries(units.map((i) => [i, owners[i]])),
  E: new Map(Object.entries(empires).map(([id, m]) => [Number(id), { m: new Set(m) }])),
  playerId,
});

const adj = (map) => (index) => map[index] ?? [];

test("getAttackableNeighbors: municipio sin vecinos atacables", () => {
  const s = makeState([0, 1, 2, 3], { 0: 0, 1: 0, 2: 2, 3: 2 }, { 0: [0, 1], 2: [2, 3] }, 0);
  assert.deepEqual(getAttackableNeighbors(s, adj({ 0: [1], 1: [0], 2: [3], 3: [2] }), 0), []);
});

test("getAttackableNeighbors: uno o varios vecinos atacables, sin duplicados", () => {
  const s = makeState([0, 1, 2, 3], { 0: 0, 1: 2, 2: 0, 3: 2 }, { 0: [0, 2], 2: [1, 3] }, 0);
  assert.deepEqual(getAttackableNeighbors(s, adj({ 0: [1], 1: [0, 2], 2: [1, 3], 3: [2] }), 0), [2]);
});

test("getAttackableNeighbors: excluye fuera de ámbito, sin dueño y municipios propios", () => {
  const s = makeState(
    [0, 1, 2, 3, 4, 5, 6, 7],
    { 0: 0, 1: 2, 2: 0, 3: 3, 4: 4, 5: 4, 6: undefined, 7: 0 },
    { 0: [0, 2, 7], 2: [1], 3: [3], 4: [4] },
    0,
  );
  assert.deepEqual(
    getAttackableNeighbors(
      s,
      adj({ 0: [1, 6, 7], 1: [0, 7], 2: [3, 4, 5], 3: [2], 4: [2], 5: [2], 6: [0], 7: [0, 1] }),
      0,
    ),
    [2, 3, 4],
  );
});

test("getAttackableNeighbors: sin imperio del jugador devuelve vacío", () => {
  const s = makeState([0], { 0: 0 }, {}, 0);
  assert.deepEqual(getAttackableNeighbors(s, adj({}), 0), []);
});

test("getAttackableNeighbors: jugador nulo o indefinido devuelve vacío", () => {
  const s = makeState([0], { 0: 0 }, { 0: [0] }, 0);
  const n = adj({ 0: [] });
  assert.deepEqual(getAttackableNeighbors(s, n, null), []);
  assert.deepEqual(getAttackableNeighbors(s, n, undefined), []);
});

test("libreFollowIds: sin jugador devuelve vacío", () => {
  const s = makeState([0], { 0: 0 }, { 0: [0] }, null);
  assert.deepEqual(libreFollowIds(s, adj({ 0: [] })), []);
});

test("libreFollowIds: sin vecinos atacables devuelve solo los municipios del jugador", () => {
  const s = makeState([0, 2, 3], { 0: 0, 2: 0, 3: 1 }, { 0: [0, 2], 1: [3] }, 0);
  assert.deepEqual(libreFollowIds(s, adj({ 0: [2], 2: [0], 3: [] })), [0, 2]);
});

test("libreFollowIds: incluye todos los municipios de cada imperio atacable sin duplicar", () => {
  const s = makeState([0, 1, 2, 3], { 0: 0, 1: 2, 2: 0, 3: 2 }, { 0: [0, 2], 2: [1, 3] }, 0);
  assert.deepEqual(libreFollowIds(s, adj({ 0: [1], 1: [0, 2], 2: [1, 3], 3: [2] })), [0, 2, 1, 3]);
});

test("libreFollowIds: entradas vacías devuelven vacío", () => {
  const empty = makeState([], {}, {}, 0);
  assert.deepEqual(libreFollowIds(empty, adj({})), []);
  const noNeighbors = makeState([0], { 0: 0 }, { 0: [0] }, 0);
  assert.deepEqual(libreFollowIds(noNeighbors, adj({ 0: [] })), [0]);
});

const resolution = (over = {}) => ({
  libreOver: false,
  empireCount: 5,
  hasPlayer: true,
  lives: 3,
  won: false,
  ...over,
});

test("resolución: victoria final con el imperio del jugador", () => {
  assert.deepEqual(resolveLibreBattleResult(resolution({ empireCount: 1, hasPlayer: true, lives: 3, won: false })), { kind: "victory" });
  assert.deepEqual(resolveLibreBattleResult(resolution({ empireCount: 1, hasPlayer: true, lives: 0, won: true })), { kind: "victory" });
});

test("resolución: game over previo tiene prioridad", () => {
  assert.deepEqual(resolveLibreBattleResult(resolution({ libreOver: true, empireCount: 1, hasPlayer: true, lives: 0, won: false })), { kind: "alreadyOver" });
});

test("resolución: victoria normal no cambia vidas", () => {
  assert.deepEqual(resolveLibreBattleResult(resolution({ empireCount: 5, hasPlayer: true, lives: 3, won: true })), { kind: "win" });
});

test("resolución: derrota resta una vida", () => {
  assert.deepEqual(resolveLibreBattleResult(resolution({ empireCount: 5, hasPlayer: true, lives: 3, won: false })), { kind: "lose", lives: 2 });
});

test("resolución: la última vida produce game over", () => {
  assert.deepEqual(resolveLibreBattleResult(resolution({ empireCount: 5, hasPlayer: true, lives: 1, won: false })), { kind: "gameOver", lives: 0 });
});

test("resolución: vida 0 o ausente usa el comportamiento actual", () => {
  assert.deepEqual(resolveLibreBattleResult(resolution({ empireCount: 5, hasPlayer: true, lives: 0, won: false })), { kind: "gameOver", lives: -1 });
  assert.deepEqual(resolveLibreBattleResult(resolution({ empireCount: 5, hasPlayer: true, lives: undefined, won: false })), { kind: "lose", lives: 4 });
});

test("resolución: un solo imperio que no es del jugador no es victoria", () => {
  assert.deepEqual(resolveLibreBattleResult(resolution({ empireCount: 1, hasPlayer: false, lives: 3, won: false })), { kind: "lose", lives: 2 });
});

test("resolución: victoria normal no aplica game over con vidas a 0", () => {
  assert.deepEqual(resolveLibreBattleResult(resolution({ empireCount: 5, hasPlayer: true, lives: 0, won: true })), { kind: "win" });
});

test("isLibreVictory: requiere un solo imperio y que sea el jugador", () => {
  assert.equal(isLibreVictory(1, true), true);
  assert.equal(isLibreVictory(2, true), false);
  assert.equal(isLibreVictory(1, false), false);
});

test("resolución: no muta la entrada", () => {
  const input = resolution({ empireCount: 5, lives: 3 });
  const snapshot = { ...input };
  resolveLibreBattleResult(input);
  assert.deepEqual(input, snapshot);
});

const libreSave = (over = {}) => makeSave({
  seed: 123,
  ep: "",
  c: "",
  round: 7,
  S: [0, 1, 2],
  ow: { 0: 0, 1: 1, 2: 2 },
  E: [
    [0, { m: [0], pop: 10 }],
    [1, { m: [1], pop: 20 }],
    [2, { m: [2], pop: 30 }],
  ],
  lives: 3,
  playerId: 1,
  ...over,
}, "libre");

test("sesión: crea identidad, imperios singleton, poblaciones y vidas por defecto", () => {
  const S = new Set([0, 1, 2]);
  const pops = new Map([[0, 10], [1, 20], [2, 30]]);
  const session = createLibreSession({ S, playerId: 1, popOf: (i) => pops.get(i) ?? 0 });
  assert.equal(session.S, S);
  assert.deepEqual(session.ow, { 0: 0, 1: 1, 2: 2 });
  assert.equal(session.E.size, 3);
  for (const id of [0, 1, 2]) {
    assert.deepEqual([...session.E.get(id).m], [id]);
    assert.equal(session.E.get(id).pop, pops.get(id));
  }
  assert.equal(session.lives, 5);
  assert.equal(session.playerId, 1);
  assert.equal(session.round, 0);
  assert.deepEqual([...S], [0, 1, 2]);
});

test("sesión: permite vidas iniciales personalizadas", () => {
  const session = createLibreSession({ S: new Set([0, 1]), playerId: 0, popOf: () => 5, lives: 3 });
  assert.equal(session.lives, 3);
  assert.equal(session.round, 0);
});

test("sesión: restaura vidas, jugador, ronda y estructuras independientes", () => {
  const save = libreSave({ round: 7, lives: 2, playerId: 1 });
  const session = restoreLibreSession(save);
  assert.ok(session);
  assert.equal(session.round, 7);
  assert.equal(session.lives, 2);
  assert.equal(session.playerId, 1);
  assert.deepEqual([...session.S], [0, 1, 2]);
  assert.deepEqual(session.ow, { 0: 0, 1: 1, 2: 2 });
  assert.equal(session.E.size, 3);
  assert.equal(session.E.get(1).pop, 20);
  session.S.add(99);
  session.ow[0] = 99;
  session.E.get(0).m.add(99);
  assert.deepEqual(save.S, [0, 1, 2]);
  assert.equal(save.ow[0], 0);
  assert.deepEqual(save.E[0][1].m, [0]);
});

test("sesión: devuelve null si faltan vidas o jugador", () => {
  const save = libreSave();
  assert.equal(restoreLibreSession({ ...save, lives: undefined }), null);
  assert.equal(restoreLibreSession({ ...save, playerId: null }), null);
});

test("sesión: decide victoria, game over y partida activa", () => {
  const victory = restoreLibreSession(libreSave({
    S: [0],
    ow: { 0: 0 },
    E: [[0, { m: [0], pop: 10 }]],
    lives: 0,
    playerId: 0,
  }));
  assert.equal(decideLibreContinue(victory), "victory");
  const active = restoreLibreSession(libreSave({ lives: 3 }));
  assert.equal(decideLibreContinue(active), "active");
  const over = restoreLibreSession(libreSave({ lives: 0 }));
  assert.equal(decideLibreContinue(over), "gameOver");
});

test("sesión: decideLibreContinue no muta la sesión", () => {
  const session = restoreLibreSession(libreSave({ lives: 0 }));
  const snapshotS = [...session.S];
  const snapshotOw = { ...session.ow };
  const snapshotE = new Map([...session.E].map(([id, e]) => [id, { m: [...e.m], pop: e.pop }]));
  decideLibreContinue(session);
  assert.deepEqual([...session.S], snapshotS);
  assert.deepEqual(session.ow, snapshotOw);
  assert.deepEqual(new Map([...session.E].map(([id, e]) => [id, { m: [...e.m], pop: e.pop }])), snapshotE);
});

const decide = (over = {}) =>
  resolveLibreBattleDecision({
    playerId: 0,
    winner: 0,
    loser: 1,
    empireCountAfter: 3,
    playerExistsAfter: true,
    lives: 3,
    alreadyOver: false,
    ...over,
  });

test("decisión: jugador atacante gana una batalla no final (alcanzable)", () => {
  assert.deepEqual(decide(), { kind: "win" });
});

test("decisión: jugador atacante pierde una batalla no final (alcanzable)", () => {
  assert.deepEqual(
    decide({ winner: 1, loser: 0, empireCountAfter: 3, playerExistsAfter: true }),
    { kind: "lose", lives: 2 },
  );
});

test("decisión: jugador atacante pierde con una vida (alcanzable)", () => {
  assert.deepEqual(
    decide({ winner: 1, loser: 0, empireCountAfter: 3, playerExistsAfter: true, lives: 1 }),
    { kind: "gameOver", lives: 0 },
  );
});

test("decisión: jugador atacante conquista el último imperio (alcanzable)", () => {
  assert.deepEqual(decide({ empireCountAfter: 1, winner: 0, loser: 1, playerExistsAfter: true }), {
    kind: "victory",
  });
});

test("decisión: jugador defensor pierde (robustez contractual)", () => {
  assert.deepEqual(
    decide({ winner: 1, loser: 0, empireCountAfter: 2, playerExistsAfter: false }),
    { kind: "lose", lives: 2 },
  );
  assert.deepEqual(
    decide({ winner: 1, loser: 0, empireCountAfter: 1, playerExistsAfter: false }),
    { kind: "lose", lives: 2 },
  );
  assert.deepEqual(
    decide({ winner: 1, loser: 0, empireCountAfter: 1, playerExistsAfter: false, lives: 1 }),
    { kind: "gameOver", lives: 0 },
  );
});

test("decisión: jugador defensor gana (robustez contractual)", () => {
  assert.deepEqual(decide({ winner: 0, loser: 1, empireCountAfter: 3, playerExistsAfter: true }), {
    kind: "win",
  });
});

test("decisión: batalla entre dos imperios ajenos (robustez contractual)", () => {
  assert.deepEqual(
    decide({ winner: 2, loser: 3, empireCountAfter: 2, playerExistsAfter: true }),
    { kind: "uninvolved" },
  );
  assert.deepEqual(
    decide({ winner: 2, loser: 3, empireCountAfter: 3, playerExistsAfter: true }),
    { kind: "uninvolved" },
  );
});

test("decisión: partida ya terminada (prioridad)", () => {
  assert.deepEqual(decide({ alreadyOver: true }), { kind: "alreadyOver" });
  assert.deepEqual(
    decide({ alreadyOver: true, lives: 0, empireCountAfter: 0, winner: 1, loser: 2 }),
    { kind: "alreadyOver" },
  );
});

test("decisión: jugador ausente en estado incompatible (robustez contractual)", () => {
  assert.deepEqual(decide({ winner: 1, loser: 2, playerExistsAfter: false }), { kind: "invalid" });
  assert.deepEqual(decide({ winner: 0, loser: 2, playerExistsAfter: false }), { kind: "invalid" });
});

test("decisión: vidas cero son inválidas (robustez contractual)", () => {
  assert.deepEqual(
    decide({ winner: 1, loser: 0, empireCountAfter: 3, playerExistsAfter: true, lives: 0 }),
    { kind: "invalid" },
  );
  assert.deepEqual(
    decide({ winner: 0, loser: 1, empireCountAfter: 3, playerExistsAfter: true, lives: 0 }),
    { kind: "invalid" },
  );
});

test("decisión: vidas ausentes o inválidas (robustez contractual)", () => {
  for (const lives of [undefined, NaN, 2.5, -1, Infinity]) {
    assert.deepEqual(
      decide({ winner: 1, loser: 0, empireCountAfter: 3, playerExistsAfter: true, lives }),
      { kind: "invalid" },
    );
  }
});

test("decisión: ganador/perdedor inconsistentes (robustez contractual)", () => {
  assert.deepEqual(decide({ winner: 1, loser: 1 }), { kind: "invalid" });
  assert.deepEqual(decide({ winner: -1, loser: 2 }), { kind: "invalid" });
  assert.deepEqual(decide({ winner: 1.5, loser: 2 }), { kind: "invalid" });
  assert.deepEqual(decide({ winner: 1, loser: 2, playerId: -1 }), { kind: "invalid" });
});

test("decisión: recuentos de imperios incoherentes (robustez contractual)", () => {
  assert.deepEqual(decide({ empireCountAfter: 0 }), { kind: "invalid" });
  assert.deepEqual(decide({ empireCountAfter: 2.5 }), { kind: "invalid" });
  assert.deepEqual(decide({ empireCountAfter: -1 }), { kind: "invalid" });
});