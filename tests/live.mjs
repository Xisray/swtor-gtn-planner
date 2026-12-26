import test from "node:test";
import assert from "node:assert/strict";
import { normalize } from "../src/storage.ts";
import { calculator, defaults, skills } from "../src/engine.ts";
import { readFile } from "node:fs/promises";
test(
  "Jedipedia → Time to Get Wet → Fire Node → GTN",
  { skip: !process.env.LIVE },
  async () => {
    const cat = JSON.parse(await readFile("public/data/catalog.json"));
    const get = async (path) => {
      const r = await fetch("https://swtorfiles.jedipedia.net/" + path, {
        headers: { Origin: "https://xisray.github.io" },
      });
      assert.equal(r.ok, true, path);
      assert.ok(r.headers.get("access-control-allow-origin"), path);
      return r.json();
    };
    const g = await get("observed/gtn/darth-malgus.json");
    const files = await Promise.all(
      skills.map(async (s) => {
        const f = await get(
          "data/crafting/" + cat.patch + "/en/" + s + ".json",
        );
        assert.equal(f.patch, cat.patch);
        assert.equal(f.skill, s);
        return f;
      }),
    );
    const d = normalize(cat, g, files);
    const m = d.jobs["16140960243418476802"],
      id = "16141179179883499668";
    assert.equal(m.normal[0].id, id);
    assert.equal(d.items[id].name, "Fire Node");
    assert.equal(g.shard, "Darth Malgus");
    assert.ok(g.asOf);
    console.log(
      cat.patch,
      g.shard,
      new Date(g.asOf),
      d.market[id]?.price,
      Object.keys(d.items).length,
      "items",
      Object.values(d.items).filter((x) => !x.icon).length,
      "without icon",
    );
    const c = calculator(
      d,
      {
        skills: { artifice: 700, archaeology: 700, "treasure-hunting": 700 },
        known: [],
      },
      "",
    );
    assert.equal(c.grades[id].value, 1);
    console.log("Grades", Object.keys(c.grades).length);
    console.time("rank");
    const rows = c.rows(defaults);
    console.timeEnd("rank");
    assert.ok(rows.find((r) => r.a.id === id));
    for (const url of [
      d.items[id].icon,
      ...["arc_combo1", ...files.map((x) => x.icon)].map(
        (i) =>
          "https://swtorfiles.jedipedia.net/icons/52/" +
          i.toLowerCase() +
          ".png",
      ),
    ]) {
      const r = await fetch(url);
      console.log(url.split("/").pop(), r.status);
      await r.body.cancel();
    }
  },
);
