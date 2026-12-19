import test from "node:test";
import assert from "node:assert/strict";
import { createLibreMode, loadLibreSave } from "../src/libreMode.ts";
import { encodeSave, makeSave } from "../src/save.ts";

const LIBRE_KEY = "cc_libre_state";
const LIMIT = 3;

const createStorage = (raw) => {
  const data = new Map();
  if (raw !== null) data.set(LIBRE_KEY, raw);
  return {
    getItem(key) {
      return data.get(key) ?? null;
    },
    setItem(key, value) {
      data.set(key, value);
    },
    removeItem(key) {
      data.delete(key);
    },
  };
};

const createHarness = ({
  save = null,
  raw = null,
  identity = false,
  lives = 5,
  over = false,
} = {}) => {
  const calls = [];
  let current = { lives, over };
  let cleared = false;
  let universeCalls = 0;
  let loadCalls = 0;
  const storage = createStorage(raw !== null ? raw : save !== null ? encodeSave(save) : null);
  const runtime = {
    getUniverse() {
      universeCalls += 1;
      return { S: new Set([0, 1, 2]), popOf: (index) => [100, 200, 300][index] };
    },
    load() {
      loadCalls += 1;
      if (identity && save !== null) return { status: "valid", save };
      return loadLibreSave(storage, LIBRE_KEY, LIMIT);
    },
    setSession(session, options) {
      calls.push({ type: "setSession", session, options });
      current = { lives: session.lives, over: Boolean(options.terminal) };
      if (options.terminal) cleared = true;
    },
    patchState(next, options) {
      calls.push({ type: "patchState", next, options });
      current = { ...current, ...next };
      if (options.terminal) cleared = true;
    },
    snapshot() {
      return { ...current };
    },
  };
  const mode = createLibreMode(runtime);
  return {
    mode,
    calls,
    get current() {
      return current;
    },
    get cleared() {
      return cleared;
    },
    get universeCalls() {
      return universeCalls;
    },
    get loadCalls() {
      return loadCalls;
    },
    setSave(next) {
      if (next === null) storage.removeItem(LIBRE_KEY);
      else storage.setItem(LIBRE_KEY, encodeSave(next));
    },
    setRaw(next) {
      if (next === null) storage.removeItem(LIBRE_KEY);
      else storage.setItem(LIBRE_KEY, next);
    },
    setCurrent(next) {
      current = next;
    },
  };
};

const libreSave = (over = {}) =>
  makeSave(
    {
      seed: 123,
      ep: "",
      c: "",
      round: 7,
      S: [0, 1, 2],
      ow: { 0: 0, 1: 1, 2: 2 },
      E: [
        [0, { m: [0], pop: 100 }],
        [1, { m: [1], pop: 200 }],
        [2, { m: [2], pop: 300 }],
      ],
      lives: 3,
      playerId: 1,
      ...over,
    },
    "libre",
  );

const battleInput = (over = {}) => ({
  playerId: 0,
  winner: 0,
  loser: 1,
  empireCountAfter: 3,
  playerExistsAfter: true,
  lives: 3,
  alreadyOver: false,
  ...over,
});

test("fachada: start crea la sesión con valores iniciales y no guarda", () => {
  const h = createHarness();
  const session = h.mode.start(1);
  assert.equal(session.playerId, 1);
  assert.equal(session.lives, 5);
  assert.equal(session.round, 0);
  assert.deepEqual([...session.S], [0, 1, 2]);
  assert.deepEqual(session.ow, { 0: 0, 1: 1, 2: 2 });
  assert.equal(session.E.size, 3);
  assert.deepEqual([...session.E.get(1).m], [1]);
  assert.equal(session.E.get(1).pop, 200);
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].type, "setSession");
  assert.equal(h.calls[0].session, session);
  assert.deepEqual(h.calls[0].options, { save: false });
  assert.equal(h.cleared, false);
  assert.equal(h.universeCalls, 1);
});

test("fachada: continue restaura una partida activa sin reescribir el guardado", () => {
  const save = makeSave(
    {
      seed: 123,
      ep: "",
      c: "",
      round: 4,
      S: [0, 1, 2],
      ow: { 0: 0, 1: 0, 2: 1 },
      E: [
        [0, { m: [0, 1], pop: 300 }],
        [1, { m: [2], pop: 300 }],
      ],
      lives: 2,
      playerId: 0,
    },
    "libre",
  );
  const h = createHarness({ save });
  assert.equal(h.mode.continue(), true);
  assert.equal(h.universeCalls, 0);
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].type, "setSession");
  assert.equal(h.calls[0].options.save, false);
  assert.equal(h.calls[0].options.terminal, undefined);
  const session = h.calls[0].session;
  assert.equal(session.lives, 2);
  assert.equal(session.playerId, 0);
  assert.equal(session.round, 4);
  assert.deepEqual([...session.S], [0, 1, 2]);
  assert.deepEqual(session.ow, { 0: 0, 1: 0, 2: 1 });
  assert.equal(session.E.size, 2);
  assert.deepEqual([...session.E.get(0).m], [0, 1]);
  assert.equal(session.E.get(0).pop, 300);
  assert.equal(session.E.get(1).pop, 300);
});

test("fachada: continue sin guardado devuelve false sin efectos", () => {
  const h = createHarness({ save: null });
  assert.equal(h.mode.continue(), false);
  assert.deepEqual(h.calls, []);
  assert.equal(h.cleared, false);
});

test("fachada: continue restaura una victoria y la marca terminal sin guardar", () => {
  const save = makeSave(
    {
      seed: 1,
      ep: "",
      c: "",
      round: 9,
      S: [0],
      ow: { 0: 0 },
      E: [[0, { m: [0], pop: 100 }]],
      lives: 3,
      playerId: 0,
    },
    "libre",
  );
  const h = createHarness({ save });
  assert.equal(h.mode.continue(), false);
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].type, "setSession");
  assert.equal(h.calls[0].options.save, false);
  assert.equal(h.calls[0].options.terminal, "victory");
  assert.equal(h.cleared, true);
});

test("fachada: continue restaura un game over y lo marca terminal sin guardar", () => {
  const save = makeSave(
    {
      seed: 2,
      ep: "",
      c: "",
      round: 5,
      S: [0, 1],
      ow: { 0: 0, 1: 1 },
      E: [
        [0, { m: [0], pop: 100 }],
        [1, { m: [1], pop: 200 }],
      ],
      lives: 0,
      playerId: 0,
    },
    "libre",
  );
  const h = createHarness({ save });
  assert.equal(h.mode.continue(), false);
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].type, "setSession");
  assert.equal(h.calls[0].options.save, false);
  assert.equal(h.calls[0].options.terminal, "gameOver");
  assert.equal(h.cleared, true);
});

test("fachada: applyBattleResult delega una victoria normal con guardado", () => {
  const h = createHarness();
  assert.equal(h.mode.applyBattleResult(battleInput()), "win");
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].type, "patchState");
  assert.deepEqual(h.calls[0].next, { lives: 3, over: false });
  assert.deepEqual(h.calls[0].options, { save: true });
  assert.equal(h.cleared, false);
});

test("fachada: applyBattleResult delega una derrota con una sola vida perdida", () => {
  const h = createHarness();
  assert.equal(
    h.mode.applyBattleResult(battleInput({ winner: 1, loser: 0 })),
    "lose",
  );
  assert.equal(h.calls.length, 1);
  assert.deepEqual(h.calls[0].next, { lives: 2, over: false });
  assert.deepEqual(h.calls[0].options, { save: true });
});

test("fachada: applyBattleResult delega un game over terminal sin guardado", () => {
  const h = createHarness();
  assert.equal(
    h.mode.applyBattleResult(battleInput({ winner: 1, loser: 0, lives: 1 })),
    "gameOver",
  );
  assert.equal(h.calls.length, 1);
  assert.deepEqual(h.calls[0].next, { lives: 0, over: true });
  assert.deepEqual(h.calls[0].options, { save: false, terminal: "gameOver" });
  assert.equal(h.cleared, true);
});

test("fachada: applyBattleResult delega la victoria final terminal sin guardado", () => {
  const h = createHarness();
  assert.equal(
    h.mode.applyBattleResult(
      battleInput({ empireCountAfter: 1, winner: 0, loser: 1 }),
    ),
    "victory",
  );
  assert.equal(h.calls.length, 1);
  assert.deepEqual(h.calls[0].next, { lives: 3, over: true });
  assert.deepEqual(h.calls[0].options, { save: false, terminal: "victory" });
  assert.equal(h.cleared, true);
});

test("fachada: applyBattleResult delega una batalla sin participación con guardado", () => {
  const h = createHarness();
  assert.equal(
    h.mode.applyBattleResult(
      battleInput({ winner: 2, loser: 3, empireCountAfter: 3 }),
    ),
    "uninvolved",
  );
  assert.equal(h.calls.length, 1);
  assert.deepEqual(h.calls[0].next, { lives: 3, over: false });
  assert.deepEqual(h.calls[0].options, { save: true });
});

test("fachada: applyBattleResult devuelve alreadyOver sin efectos", () => {
  const h = createHarness();
  assert.equal(
    h.mode.applyBattleResult(
      battleInput({
        alreadyOver: true,
        lives: 0,
        empireCountAfter: 0,
        winner: 1,
        loser: 2,
      }),
    ),
    "alreadyOver",
  );
  assert.deepEqual(h.calls, []);
  assert.equal(h.cleared, false);
});

test("fachada: applyBattleResult devuelve invalid sin efectos de juego", () => {
  const h = createHarness();
  assert.equal(
    h.mode.applyBattleResult(battleInput({ winner: 1, loser: 1 })),
    "invalid",
  );
  assert.deepEqual(h.calls, []);
  assert.equal(h.cleared, false);
});

test("fachada: una derrota aplica una sola vez y no muta la entrada", () => {
  const h = createHarness();
  const input = battleInput({ winner: 1, loser: 0, lives: 2 });
  const snapshot = { ...input };
  assert.equal(h.mode.applyBattleResult(input), "lose");
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls.filter((call) => call.type === "patchState").length, 1);
  assert.equal(h.calls.filter((call) => call.type === "setSession").length, 0);
  assert.equal(h.calls[0].next.lives, 1);
  assert.deepEqual(input, snapshot);
});

test("fachada: los efectos persistentes no piden terminal y los terminales no piden guardado", () => {
  for (const [input, effect] of [
    [battleInput(), "win"],
    [battleInput({ winner: 1, loser: 0 }), "lose"],
    [battleInput({ winner: 2, loser: 3 }), "uninvolved"],
  ]) {
    const h = createHarness();
    assert.equal(h.mode.applyBattleResult(input), effect);
    assert.equal(h.calls.length, 1);
    assert.equal(h.calls[0].options.save, true);
    assert.equal(h.calls[0].options.terminal, undefined);
    assert.equal(h.cleared, false);
  }

  for (const [input, effect] of [
    [battleInput({ empireCountAfter: 1 }), "victory"],
    [battleInput({ winner: 1, loser: 0, lives: 1 }), "gameOver"],
  ]) {
    const h = createHarness();
    assert.equal(h.mode.applyBattleResult(input), effect);
    assert.equal(h.calls.length, 1);
    assert.equal(h.calls[0].options.save, false);
    assert.equal(h.calls[0].options.terminal, effect);
    assert.equal(h.cleared, true);
  }
});

test("fachada: isOver delega en el runtime y no guarda estado propio", () => {
  const h = createHarness({ lives: 3, over: false });
  assert.equal(h.mode.isOver(), false);
  h.setCurrent({ lives: 3, over: true });
  assert.equal(h.mode.isOver(), true);
});

test("fachada: isOver refleja un game over aplicado", () => {
  const h = createHarness();
  h.mode.applyBattleResult(battleInput({ winner: 1, loser: 0, lives: 1 }));
  assert.equal(h.mode.isOver(), true);
});

const invalidRaw = JSON.stringify({
  v: 1,
  seed: 42,
  ep: "ep2",
  c: "",
  round: 2,
  S: [0, 1],
  ow: { 0: 0, 1: 1 },
  E: [
    [0, { m: [0], pop: 10 }],
    [1, { m: [1], pop: 20 }],
  ],
  lives: -1,
  playerId: 0,
});

test("fachada: continueResult sin guardado devuelve missing sin efectos", () => {
  const h = createHarness({ save: null });
  assert.deepEqual(h.mode.continueResult(), { status: "missing" });
  assert.equal(h.loadCalls, 1);
  assert.deepEqual(h.calls, []);
  assert.equal(h.cleared, false);
});

test("fachada: continueResult con guardado inválido devuelve invalid sin efectos", () => {
  const h = createHarness({ raw: invalidRaw });
  assert.deepEqual(h.mode.continueResult(), { status: "invalid" });
  assert.equal(h.loadCalls, 1);
  assert.deepEqual(h.calls, []);
  assert.equal(h.cleared, false);
});

test("fachada: continueResult restaura una partida activa con estado y metadatos", () => {
  const save = libreSave({
    seed: 123456789,
    ep: "ep7",
    round: 4,
    lives: 2,
    playerId: 0,
    S: [0, 1, 2],
    ow: { 0: 0, 1: 0, 2: 1 },
    E: [
      [0, { m: [0, 1], pop: 300 }],
      [1, { m: [2], pop: 300 }],
    ],
  });
  const h = createHarness({ save });
  const result = h.mode.continueResult();
  assert.equal(result.status, "active");
  if (result.status !== "active") return;
  assert.equal(result.session.lives, 2);
  assert.equal(result.session.playerId, 0);
  assert.equal(result.session.round, 4);
  assert.deepEqual([...result.session.S], [0, 1, 2]);
  assert.deepEqual(result.session.ow, { 0: 0, 1: 0, 2: 1 });
  assert.equal(result.session.E.size, 2);
  assert.deepEqual([...result.session.E.get(0).m], [0, 1]);
  assert.equal(result.session.E.get(0).pop, 300);
  assert.equal(result.session.E.get(1).pop, 300);
  assert.equal(h.loadCalls, 1);
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].type, "setSession");
  assert.deepEqual(h.calls[0].options, { save: false });
  assert.equal(h.cleared, false);
});

test("fachada: continueResult recupera exactamente el seed del guardado", () => {
  const h = createHarness({ save: libreSave({ seed: 20261218, lives: 2 }) });
  const result = h.mode.continueResult();
  assert.equal(result.status, "active");
  if (result.status !== "active") return;
  assert.equal(result.seed, 20261218);
  assert.equal(result.session.lives, 2);
});

test("fachada: continueResult recupera exactamente el ep del guardado", () => {
  const h = createHarness({ save: libreSave({ ep: "ep42", lives: 2 }) });
  const result = h.mode.continueResult();
  assert.equal(result.status, "active");
  if (result.status !== "active") return;
  assert.equal(result.ep, "ep42");
});

test("fachada: continueResult restaura una victoria terminal con metadatos", () => {
  const save = makeSave(
    {
      seed: 555,
      ep: "ep1",
      c: "",
      round: 9,
      S: [0],
      ow: { 0: 0 },
      E: [[0, { m: [0], pop: 100 }]],
      lives: 3,
      playerId: 0,
    },
    "libre",
  );
  const h = createHarness({ save });
  const result = h.mode.continueResult();
  assert.equal(result.status, "victory");
  if (result.status !== "victory") return;
  assert.equal(result.session.lives, 3);
  assert.equal(result.session.playerId, 0);
  assert.equal(result.session.round, 9);
  assert.equal(result.session.E.size, 1);
  assert.equal(result.seed, 555);
  assert.equal(result.ep, "ep1");
  assert.equal(h.loadCalls, 1);
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].type, "setSession");
  assert.deepEqual(h.calls[0].options, { save: false, terminal: "victory" });
  assert.equal(h.cleared, true);
});

test("fachada: continueResult restaura un game over terminal con metadatos", () => {
  const save = makeSave(
    {
      seed: 777,
      ep: "ep3",
      c: "",
      round: 5,
      S: [0, 1],
      ow: { 0: 0, 1: 1 },
      E: [
        [0, { m: [0], pop: 100 }],
        [1, { m: [1], pop: 200 }],
      ],
      lives: 0,
      playerId: 0,
    },
    "libre",
  );
  const h = createHarness({ save });
  const result = h.mode.continueResult();
  assert.equal(result.status, "gameOver");
  if (result.status !== "gameOver") return;
  assert.equal(result.session.lives, 0);
  assert.equal(result.session.playerId, 0);
  assert.equal(result.session.round, 5);
  assert.equal(result.session.E.size, 2);
  assert.equal(result.seed, 777);
  assert.equal(result.ep, "ep3");
  assert.equal(h.loadCalls, 1);
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].type, "setSession");
  assert.deepEqual(h.calls[0].options, { save: false, terminal: "gameOver" });
  assert.equal(h.cleared, true);
});

test("fachada: continue mantiene la compatibilidad booleana y delega en continueResult", () => {
  const active = createHarness({ save: libreSave({ lives: 2 }) });
  assert.equal(active.mode.continue(), true);
  assert.equal(active.loadCalls, 1);
  assert.equal(active.calls.filter((call) => call.type === "setSession").length, 1);

  const victory = createHarness({
    save: makeSave(
      {
        seed: 1,
        ep: "",
        c: "",
        round: 9,
        S: [0],
        ow: { 0: 0 },
        E: [[0, { m: [0], pop: 100 }]],
        lives: 3,
        playerId: 0,
      },
      "libre",
    ),
  });
  assert.equal(victory.mode.continue(), false);
  assert.equal(victory.loadCalls, 1);
  assert.equal(victory.calls.filter((call) => call.type === "setSession").length, 1);
  assert.deepEqual(victory.calls[0].options, { save: false, terminal: "victory" });

  const missing = createHarness({ save: null });
  assert.equal(missing.mode.continue(), false);
  assert.equal(missing.loadCalls, 1);
  assert.deepEqual(missing.calls, []);

  const invalid = createHarness({ raw: invalidRaw });
  assert.equal(invalid.mode.continue(), false);
  assert.equal(invalid.loadCalls, 1);
  assert.deepEqual(invalid.calls, []);
});

test("fachada: continue y continueResult no duplican la carga ni la restauración", () => {
  const active = createHarness({ save: libreSave({ lives: 2 }) });
  assert.equal(active.mode.continue(), true);
  assert.equal(active.loadCalls, 1);
  assert.equal(active.calls.filter((call) => call.type === "setSession").length, 1);
  assert.equal(active.calls.filter((call) => call.type === "patchState").length, 0);

  const gameOver = createHarness({ save: libreSave({ lives: 0 }) });
  assert.equal(gameOver.mode.continueResult().status, "gameOver");
  assert.equal(gameOver.loadCalls, 1);
  assert.equal(gameOver.calls.filter((call) => call.type === "setSession").length, 1);
  assert.equal(gameOver.calls.filter((call) => call.type === "patchState").length, 0);
});

test("fachada: continueResult no muta el guardado original", () => {
  const save = libreSave({ seed: 24680, ep: "ep9", lives: 4 });
  const snapshot = structuredClone(save);
  const h = createHarness({ save, identity: true });
  const result = h.mode.continueResult();
  assert.equal(result.status, "active");
  if (result.status !== "active") return;
  assert.deepEqual(save, snapshot);
  assert.equal(result.seed, 24680);
  assert.equal(result.ep, "ep9");
  assert.notEqual(result.session.S, save.S);
  assert.notEqual(result.session.ow, save.ow);
  assert.notEqual(result.session.E, save.E);
});