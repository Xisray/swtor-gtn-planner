import test from "node:test";
import assert from "node:assert/strict";
import {
  calculator,
  defaults,
  available,
  net,
  expected,
} from "../src/engine.ts";
const hero = {
  skills: { artifice: 20, archaeology: 10 },

  known: [],
};
const price = (price, quantity = 100) => ({
  price,
  median7d: price,
  sold7d: 10,
  quantity,
});
const mat = (id, quantity) => ({ id, quantity });
const recipe = (id, quantity, ...materials) => ({
  id,
  name: id,
  skill: "artifice",
  skillLevel: 1,
  itemId: id,
  timeMs: 60000,
  quantity,
  materials,
});
const reward = (id, amount, percent = "100%") => ({ id, amount, percent });
const mission = {
  id: "m",
  skill: "archaeology",
  skillLevel: 10,
  timeMs: 120000,
  cost: 120,
  normal: [reward("x", "1–3"), reward("y", "4", "50%")],
};
function solve(jobs, market) {
  return calculator({ jobs, market, items: {} }, hero, "0");
}
test("sale and commission", () => {
  assert.equal(net({ ...price(2000), median7d: 1875 }, "20"), 1500);
  assert.ok(Number.isNaN(net({ ...price(100), sold7d: 0 }, "")));
  const r = recipe("a", 1, mat("b", 1));
  const c = solve([r], { a: price(1500), b: price(1000) });
  assert.equal(c.rows({ ...defaults, min: "500" })[0].a.each, 500);
  assert.equal(c.rows({ ...defaults, min: "501" }).length, 0);
});
test("requirements and discovery", () => {
  assert.equal(available(mission, hero), "");
  assert.ok(available({ ...mission, skillLevel: 11 }, hero));
  assert.ok(available({ ...mission, locked: true }, hero));
  assert.equal(expected(reward("f", "1–2")), 1.5);
});
test("shares, expected rewards and rounded launches", () => {
  const c = solve([mission], { x: price(100), y: price(50) });
  assert.equal(c.mission(mission, "x").share, 80);
  assert.equal(c.calculate(mission, "x", 3).profit, 240);
  assert.equal(c.rows(defaults)[0].a.hour, 3600);
  assert.ok(
    solve([mission], { x: price(100) }).calculate(mission, "x", 1).error,
  );
});
test("partial GTN purchases can combine with two launches", () => {
  const r = recipe("a", 1, mat("x", 12));
  const c = solve([r, mission], {
    a: price(500),
    x: price(10, 8),
    y: price(10),
  });
  assert.equal(c.quote(r, 1).missing, 4);
  const a = c.calculate(r, "a", 1);
  assert.equal(a.buy.x, 8);
  assert.equal(a.launch, 240);
  assert.equal(a.cost, 200);
  assert.equal(a.ms, 300000);
});
test("intermediate quantities round up and shared demand is pooled", () => {
  const r = recipe("a", 2, mat("b", 1), mat("c", 1));
  const b = recipe("b", 3, mat("x", 2)),
    c = recipe("c", 1, mat("x", 1));
  const a = solve([r, b, c], { a: price(100), x: price(10) }).calculate(
    r,
    "a",
    3,
  );
  assert.equal(a.output, 4);
  assert.equal(a.left.b, 1);
  assert.equal(a.buy.x, 4);
  assert.equal(a.profit, 360);
});
test("mixed search accounts for shared lot limits and rounded yields across branches", () => {
  const r = recipe("a", 1, mat("b", 3), mat("c", 2));
  const b = recipe("b", 2, mat("x", 3)),
    c = recipe("c", 2, mat("x", 2));
  const a = solve([r, b, c], {
    a: price(100),
    b: price(7),
    c: price(5),
    x: price(2, 5),
  }).calculate(r, "a", 1);
  assert.equal(a.cost, 17);
  assert.equal(a.buy.x, 5);
  assert.equal(a.buy.b, 1);
});
test("self-referential recipes are not free", () => {
  const r = recipe("a", 1, mat("a", 1));
  assert.ok(solve([r], { a: price(10) }).calculate(r, "a", 1).error);
});
test("single-key sorting respects directions and keeps unavailable results last", () => {
  const c = solve(
    ["a", "b", "c", "d"].map((k) => recipe(k, 1, mat("x", 1))),
    {
      x: price(10),
      a: price(40),
      b: price(30),
      c: { ...price(20), sold7d: 20 },
      d: { ...price(30), median7d: 0, sold7d: 90 },
    },
  );
  const ids = (desc) =>
    c
      .rows({
        ...defaults,
        sort: { field: "sold", desc },
      })
      .map((x) => x.a.id);
  assert.deepEqual(ids(true), ["c", "a", "b", "d"]);
  assert.deepEqual(ids(false), ["a", "b", "c", "d"]);
});
test("full quote accounts for batch size and limits", () => {
  const a = recipe("a", 2, mat("b", 2), mat("x", 1));
  const c = solve([a], { a: price(100), b: price(30, 3), x: price(5) });
  assert.deepEqual(c.quote(a, 3), { full: 130, partial: 100, missing: 1 });
});
import { blank, checkDB, mergeData, checkRecord } from "../src/model.ts";
test("old filter and preset data keep the selected sort field", () => {
  const db = blank();
  const legacy = {
    hour: true,
    query: "",
    mode: 2,
    stock: true,
    group: "Все",
    min: "",
    sold: "",
  };
  db.filter = { ...legacy };
  db.servers[db.server].heroes = [
    {
      ...hero,
      name: "Old",
      skills: { ...hero.skills, "treasure-hunting": 10 },
      presets: { old: legacy },
    },
  ];
  checkDB(db);
  assert.deepEqual(db.filter.sort, { field: "hour", desc: true });
  assert.equal(db.servers[db.server].skills["treasure-hunting"], 10);
});
test("grade estimates and item overrides", () => {
  const base = {
    items: {
      1: { id: "1", name: "Gem" },
      2: { id: "2", name: "Ring" },
      3: { id: "3", name: "Ore" },
    },
    jobs: {
      m: { ...mission, grade: 2, normal: [reward("1", "1")] },
      r: recipe("2", 1, mat("1", 2)),
    },
    market: {},
  };
  const g = calculator(base, hero, "").grades;
  assert.equal(g["1"].value, 2);
  assert.equal(g["1"].estimated, false);
  assert.equal(g["2"].value, 2);
  assert.equal(g["2"].estimated, true);
  assert.equal(g["3"], undefined);
  const edited = mergeData(base, { "item:2": { fields: { grade: 7 } } });
  assert.equal(calculator(edited, hero, "").grades["2"].value, 7);
  assert.throws(() =>
    checkRecord({ id: "2", name: "Ring", grade: -1 }, "item"),
  );
});
test("old profiles drop retired controls and retain the first sort key", () => {
  const db = blank();
  db.filter = {
    ...defaults,
    stock: true,
    sort: [
      { field: "sold", desc: false },
      { field: "each", desc: true },
    ],
  };
  db.servers[db.server].heroes = [
    {
      ...hero,
      skills: { ...hero.skills, diplomacy: 1 },
      name: "A",
      presets: {},
      stock: { 1: 9 },
    },
  ];
  checkDB(db);
  assert.deepEqual(db.filter.sort, { field: "sold", desc: false });
  assert.equal("heroes" in db.servers[db.server], false);
});

test("aggregate identical leaf materials before rounding mission launches", () => {
  const jobs = [
    mission,
    recipe("a", 1, mat("b", 2), mat("x", 1)),
    recipe("b", 3, mat("x", 1)),
  ];
  const route = solve(jobs, {}).routes("a", 1)[0];
  assert.equal(route.childrenCost, 120);
  assert.equal(route.childrenMs, 180000);
  assert.equal(route.ms, 240000);
  assert.equal(route.partial, false);
  const other = calculator(
    { jobs, market: {}, items: {} },
    { skills: { artifice: 20 }, known: [] },
    "",
  ).routes("a", 1)[0];
  assert.equal(other.restricted, true);
  assert.equal(other.childrenCost, 120);
});
test("possible missions show a launch, never invent a yield", () => {
  const jobs = [
    {
      ...mission,
      normal: [],
      grade: 9,
      rewardText: "Moderate Yield: Grade 9 Power Crystals",
    },
    recipe("a", 1, mat("x", 3)),
  ];
  const c = calculator(
    {
      jobs,
      market: {},
      items: {
        x: { id: "x", name: "Crystal", kind: "Power Crystal", grade: 9 },
      },
    },
    hero,
    "",
  );
  assert.equal(c.routes("x", 3)[0].estimated, true);
  assert.equal(c.routes("a", 1)[0].partial, true);
  assert.equal(c.routes("a", 1)[0].cost, 120);
  assert.equal(c.by.x, undefined);
});
test("multiple grades and numeric and text sorting", () => {
  const jobs = [recipe("a", 1, mat("x", 1)), recipe("b", 1, mat("x", 1))];
  const c = calculator(
    {
      jobs,
      market: { a: price(30), b: price(10), x: price(1) },
      items: {
        a: { id: "a", name: "Zulu", grade: 9 },
        b: { id: "b", name: "Alpha", grade: 2 },
      },
    },
    hero,
    "",
  );
  assert.equal(c.rows({ ...defaults, grades: [9] })[0].a.id, "a");
  for (const field of ["name", "grade", "price", "each", "hour"]) {
    for (const desc of [true, false]) {
      const r = c.rows({ ...defaults, grades: [2, 9], sort: { field, desc } });
      assert.equal(r.length, 2);
      assert.equal(r[0].a.id, desc ? "a" : "b");
    }
  }
});
