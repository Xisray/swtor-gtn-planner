import { get, set } from "idb-keyval";
export const servers = [
  "Darth Malgus",
  "Satele Shan",
  "Shae Vizla",
  "Star Forge",
  "The Leviathan",
  "Tulak Hord",
];
async function load(path: string, check: (x: any) => boolean) {
  try {
    const res = await fetch(path, {
      signal: AbortSignal.timeout(18000),
      cache: "no-cache",
    });
    const d = await res.json();
    if (!res.ok || !check(d)) throw Error();
    await set(path, d).catch(() => {});
    return { d, offline: false };
  } catch {
    const d = await get(path);
    if (!d || !check(d))
      throw Error("Нет данных. Проверьте сеть и обновите GTN.");
    return { d, offline: true };
  }
}
export async function fetchData(p: { server: string }) {
  const base = "https://swtorfiles.jedipedia.net/";
  const [c, g] = await Promise.all([
    load("./data/catalog.json", (x) => !!x.patch && !!x.rewards),
    load(
      base +
        "observed/gtn/" +
        p.server.toLowerCase().replaceAll(" ", "-") +
        ".json",
      (x) => x.shard === p.server && x.schema === 1 && x.listings.length > 0,
    ),
  ]);
  const patch = c.d.patch;

  const files = await Promise.all(
    skills.map((skill) =>
      load(
        base + "data/crafting/" + patch + "/en/" + skill + ".json",
        (x) => x.schema === 1 && x.skill === skill && x.patch === patch,
      ),
    ),
  );
  return normalize(
    c.d,
    g.d,
    files.map((x) => x.d),
    c.offline || g.offline || files.some((x) => x.offline),
  );
}
import { skills, type Base } from "./engine.ts";
export function normalize(c: any, g: any, files: any[], offline = false): Base {
  const d: Base = {
    items: {},
    jobs: {},
    market: {},
    asOf: g.asOf,
    patch: c.patch,
    offline,
  };
  function item(id: string, name: string, icon?: string, quality?: number) {
    if (typeof id !== "string") throw Error("Неверный ID");
    const prev = d.items[id];
    d.items[id] = {
      id,
      name: prev?.name || name || id,
      icon: prev?.icon || c.icons?.[id] || icon,
      grade: c.grades?.[id] ?? prev?.grade,
      kind: c.types?.[id],
      quality: prev?.quality || quality,
    };
  }
  for (const id in c.names) item(id, c.names[id], c.icons?.[id]);
  for (const p of g.listings) {
    if (typeof p.item !== "string") throw Error("Неверный ID GTN");
    d.market[p.item] = p;
  }
  for (const f of files) {
    for (const j of [...f.recipes, ...f.missions]) {
      if (j.deprecated) continue;
      if (typeof j.id !== "string") throw Error("Неверный ID работы");
      if (j.itemId) {
        item(j.itemId, j.name, j.icon, j.quality);
        for (const a of j.materials) item(a.id, a.name, a.icon, a.quality);
      }
      const normal = c.rewards[j.id]?.normal || [];
      if (!j.itemId && j.grade) {
        for (const discovery of [j.discovery, ...(j.discoveries || [])]) {
          const x = d.items[discovery?.id];
          if (x) x.grade ??= j.grade;
        }
      }
      for (const a of normal) item(a.id, c.names[a.id]);
      d.jobs[j.id] = {
        id: j.id,
        name: j.name,
        skill: f.skill,
        rewardText: j.rewardText,
        skillLevel: j.skillLevel,
        grade: j.grade,
        timeMs: j.timeMs,
        quantity: j.quantity ?? 1,
        itemId: j.itemId,
        materials: (j.materials || []).map(({ id, quantity }: any) => ({
          id,
          quantity,
        })),
        normal,
        cost: j.cost ?? 0,
        locked: j.itemId
          ? !j.sources?.some((s: any) =>
              ["starter", "trainer"].includes(s.type),
            )
          : !!(j.unlockable || j.discovery || j.discoveries?.length),
      };
    }
  }
  return d;
}
