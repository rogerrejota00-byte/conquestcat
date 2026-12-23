import test from "node:test";
import assert from "node:assert/strict";
import { parseSimState } from "../src/sim-export.ts";

const ctx = {
  unitMode: "m",
  unitPlural: "municipis",
  M: [
    ["Barcelona", "Barcelonès", 1600000],
    ["Badalona", "Barcelonès", 220000],
    ["Girona", "Gironès", 100000],
  ],
  byCodi: new Map([
    ["08019", 0],
    ["08015", 1],
    ["17079", 2],
  ]),
  byName: new Map([
    ["barcelona", 0],
    ["badalona", 1],
    ["girona", 2],
  ]),
  byC: {
    Barcelonès: [0, 1],
    Gironès: [2],
  },
};

test("parseSimState importa formato v2 y rellena independientes", () => {
  const res = parseSimState(
    {
      versio: 2,
      unitat: "municipis",
      llavor: 12345,
      episodi: 4,
      batalla: 6,
      imperis: [
        { capital: "Barcelona", municipis: ["Barcelona", "Badalona"] },
      ],
    },
    ctx,
  );
  assert.equal(res.seed, 12345);
  assert.equal(res.round, 6);
  assert.equal(res.ep, "2");
  assert.deepEqual(res.S, [0, 1, 2]);
  assert.deepEqual(res.ow, { 0: 0, 1: 0, 2: 2 });
  assert.deepEqual(res.E, [
    [0, { m: [0, 1], pop: 1820000 }],
    [2, { m: [2], pop: 100000 }],
  ]);
});

test("parseSimState rechaza unitat incompatible", () => {
  assert.throws(
    () => parseSimState({ unitat: "comarques", imperis: [] }, ctx),
    /Aquest fitxer és de comarques, no de municipis/,
  );
});

test("parseSimState rechaza municipio duplicado o fuera de ámbito", () => {
  assert.throws(
    () =>
      parseSimState(
        {
          imperis: [
            { capital: "Barcelona", municipis: ["Barcelona"] },
            { capital: "Badalona", municipis: ["Barcelona", "Badalona"] },
          ],
        },
        ctx,
      ),
    /surt en dos imperis/,
  );

  assert.throws(
    () =>
      parseSimState(
        {
          comarca: "Barcelonès",
          imperis: [{ capital: "Girona", municipis: ["Girona"] }],
        },
        ctx,
      ),
    /no és dins l'àmbit/,
  );
});

test("parseSimState soporta formato legacy factions", () => {
  const res = parseSimState(
    {
      llavor: 99,
      game: {
        save: {
          battles: 3,
          engine: {
            factions: [
              { capitalId: "08019", population: 500, territories: ["08019", "08015"] },
            ],
          },
        },
      },
    },
    ctx,
  );
  assert.equal(res.round, 3);
  assert.deepEqual(res.E[0], [0, { m: [0, 1], pop: 500 }]);
  assert.deepEqual(res.E[1], [2, { m: [2], pop: 100000 }]);
});
