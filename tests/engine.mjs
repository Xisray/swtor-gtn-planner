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
  stock: {},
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
function solve(jobs, market, stock = {}) {
  return calculator({ jobs, market, items: {} }, { ...hero, stock }, "0", true);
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
  assert.equal(c.plan(mission, "x", 3, 4).profit, 240);
  assert.equal(c.rows(defaults)[0].a.hour, 3600);
  assert.ok(solve([mission], { x: price(100) }).plan(mission, "x", 1, 4).error);
});
test("partial GTN purchases can combine with two launches", () => {
  const r = recipe("a", 1, mat("x", 12));
  const c = solve([r, mission], {
    a: price(500),
    x: price(10, 8),
    y: price(10),
  });
  assert.match(c.plan(r, "a", 1, 1).error, /8\/12/);
  const a = c.plan(r, "a", 1, 3);
  assert.equal(a.buy.x, 8);
  assert.equal(a.launch, 240);
  assert.equal(a.cost, 200);
  assert.equal(a.ms, 300000);
});
test("shared stock, rounding, intermediates, no mutation", () => {
  const r = recipe("a", 2, mat("b", 1), mat("c", 1));
  const b = recipe("b", 3, mat("x", 2)),
    c = recipe("c", 1, mat("x", 1));
  const stock = { x: 4, c: 1 };
  const a = solve(
    [r, b, c],
    { a: price(100), x: price(10), c: price(40) },
    stock,
  ).plan(r, "a", 3, 2);
  assert.equal(a.output, 4);
  assert.equal(a.left.b, 1);
  assert.equal(a.used.x, 3);
  assert.equal(a.profit, 330);
  assert.deepEqual(stock, { x: 4, c: 1 });
});
test("unknown stock value keeps current spending", () => {
  const r = recipe("a", 1, mat("b", 1), mat("c", 1));
  const a = solve([r], { a: price(2), c: price(1) }, { b: 1 }).plan(
    r,
    "a",
    1,
    1,
  );
  assert.equal(a.cash, 1);
  assert.ok(a.error);
});
test("stock limits are hard constraints even with cheap listings", () => {
  const r = recipe("a", 1, mat("x", 2));
  const c = solve([r], { a: price(50), x: price(1) }, { x: 3 });
  assert.equal(c.plan(r, "a", 2, 3, false, ["x"]).exhausted, true);
  assert.equal(c.plan(r, "a", 1, 3, false, ["x"]).used.x, 2);
  assert.equal(c.plan(r, "a", 2, 3).buy.x, 1);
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
  }).plan(r, "a", 1, 3);
  assert.equal(a.cost, 17);
  assert.equal(a.buy.x, 5);
  assert.equal(a.buy.b, 1);
});
test("self-referential recipes are not free", () => {
  const r = recipe("a", 1, mat("a", 1));
  assert.ok(solve([r], { a: price(10) }).plan(r, "a", 1, 3).error);
});
test("multi-key sorting respects directions and keeps unavailable results last", () => {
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
        sort: [
          { field: "sold", desc },
          { field: "each", desc: !desc },
        ],
      })
      .map((x) => x.a.id);
  assert.deepEqual(ids(true), ["c", "b", "a", "d"]);
  assert.deepEqual(ids(false), ["a", "b", "c", "d"]);
});
test("manual procurement, stock and full GTN comparison", () => {
  const a = recipe("a", 2, mat("b", 2), mat("x", 1));
  const b = recipe("b", 1, mat("y", 1));
  const c = solve(
    [a, b],
    { a: price(100), b: price(30, 3), x: price(5), y: price(1) },
    { b: 1 },
  );
  assert.deepEqual(c.quote(a, 3), { full: 130, partial: 100, missing: 1 });
  const p = (choices) => c.plan(a, "a", 3, 3, false, [], choices);
  assert.equal(p({ b: "buy" }).cash, 100);
  assert.equal(p({ b: "work", x: "buy" }).cash, 13);
  assert.ok(p({ x: "work" }).error);
});
import { blank, checkDB } from "../src/model.ts";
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
  db.servers[db.server].heroes.push({
    ...hero,
    name: "Old",
    skills: { ...hero.skills, "treasure-hunting": 10 },
    presets: { old: legacy },
  });
  checkDB(db);
  assert.deepEqual(db.filter.sort, [{ field: "hour", desc: true }]);
  assert.deepEqual(legacy.sort, db.filter.sort);
  assert.equal("mode" in legacy, false);
});
