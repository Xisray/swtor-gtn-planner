import {
  defaults,
  columns,
  groups,
  skills,
  expected,
  type Hero,
  type Base,
  type Job,
  type Item,
  type Filters,
} from "./engine.ts";
import { servers } from "./storage.ts";
export type Server = { fee: string; heroes: Hero[] };
export type Patch = {
  patch: string;
  old: Record<string, any>;
  fields: Record<string, any>;
};
export type DB = {
  server: string;
  servers: Record<string, Server>;

  fixes: Record<string, Patch>;
  filter: Filters;
};
export const blank = (): DB => ({
  server: servers[0],
  servers: Object.fromEntries(servers.map((s) => [s, { fee: "", heroes: [] }])),

  fixes: {},
  filter: defaults,
});
export const key = "swtor-gtn-planner-v1";
export function mergeData(base: Base, fixes: DB["fixes"]) {
  const d = { ...base, items: { ...base.items }, jobs: { ...base.jobs } };
  for (const [k, p] of Object.entries(fixes)) {
    const [type, id] = k.split(":");
    // Keep orphaned edits for review after a patch, but never run partial jobs.
    if (type === "job" && !d.jobs[id]) {
      try {
        checkRecord({ ...p.fields, id }, type);
      } catch {
        continue;
      }
    }
    if (type === "item")
      d.items[id] = { ...d.items[id], ...p.fields, id } as Item;
    else
      d.jobs[id] = {
        ...({
          materials: [],
          normal: [],
          cost: 0,
          quantity: 1,
        } as Partial<Job>),
        ...d.jobs[id],
        ...p.fields,
        id,
      } as Job;
  }
  return d;
}
const idOK = (id: any) => typeof id === "string" && /^\d+$/.test(id);
const num = (n: any) => Number.isSafeInteger(n) && n >= 0;
export function checkRecord(v: any, type: string) {
  if (!idOK(v.id) || typeof v.name !== "string" || !v.name.trim())
    throw Error("Нужны строковый ID и название");
  if (v.grade != null && (!num(v.grade) || !v.grade))
    throw Error("Грейд должен быть положительным целым числом");
  if (type === "item") {
    if (v.icon != null && typeof v.icon !== "string")
      throw Error("Неверная иконка");
    return;
  }
  if (
    (v.grade != null && !num(v.grade)) ||
    !skills.includes(v.skill) ||
    !num(v.skillLevel) ||
    !num(v.timeMs) ||
    !v.timeMs ||
    typeof v.locked !== "boolean"
  )
    throw Error("Проверьте профессию, навык, время и доступность");
  if (
    v.itemId
      ? !idOK(v.itemId) ||
        !num(v.quantity) ||
        !v.quantity ||
        !Array.isArray(v.materials) ||
        !v.materials.every(
          (a: any) => idOK(a.id) && num(a.quantity) && a.quantity > 0,
        )
      : !num(v.cost) ||
        !Array.isArray(v.normal) ||
        !v.normal.every((a: any) => idOK(a.id) && expected(a) > 0)
  )
    throw Error("Проверьте состав, награды и выход");
}
export function checkDB(db: DB, base?: Base) {
  const fail = () => {
    throw Error("Неверные данные файла");
  };
  delete (db as any).theme;
  const filters = (f: Filters & { hour?: boolean; mode?: number }) => {
    if (f && !f.sort && typeof f.hour === "boolean")
      f.sort = { field: f.hour ? "hour" : "each", desc: true };
    if (f) {
      delete f.hour;
      delete f.mode;
      delete (f as any).stock;
      if (Array.isArray(f.sort)) f.sort = f.sort[0];
    }
    if (
      !f ||
      typeof f.query !== "string" ||
      !f.sort ||
      !Object.hasOwn(columns, f.sort.field) ||
      typeof f.sort.desc !== "boolean" ||
      typeof f.group !== "string" ||
      typeof f.min !== "string" ||
      typeof f.sold !== "string"
    )
      fail();
  };
  filters(db.filter);
  if (!servers.includes(db.server)) fail();
  for (const s of servers) {
    const { fee, heroes } = db.servers[s];
    if (
      typeof fee !== "string" ||
      !(+fee >= 0 && +fee <= 100) ||
      !Array.isArray(heroes)
    )
      fail();
    for (const h of heroes) {
      if (
        typeof h.name !== "string" ||
        !h.name.trim() ||
        !Array.isArray(h.known) ||
        !h.known.every(idOK) ||
        !Object.values(groups).every(
          (g) => g.filter((k) => num(h.skills[k])).length === 1,
        ) ||
        Object.keys(h.skills).length !== 3
      )
        fail();
      delete (h as any).stock;
      Object.values(h.presets).forEach(filters);
    }
  }
  for (const [k, p] of Object.entries(db.fixes)) {
    if (
      !/^(item|job):\d+$/.test(k) ||
      !p.old ||
      !p.fields ||
      typeof p.patch !== "string"
    )
      fail();
    const [type, id] = k.split(":");
    if (base)
      checkRecord(
        { ...(type === "item" ? base.items : base.jobs)[id], ...p.fields, id },
        type,
      );
  }
}
export function readDB(): DB {
  try {
    const b = JSON.parse(localStorage.getItem(key) || "null");
    if (
      b?.servers &&
      Object.values(b.servers).some((s: any) =>
        s.heroes?.some((h: any) => Object.keys(h.stock || {}).length),
      )
    ) {
      try {
        if (!localStorage.getItem(key + "-before-simplification"))
          localStorage.setItem(
            key + "-before-simplification",
            JSON.stringify(b),
          );
      } catch {}
    }
    checkDB(b);
    return b;
  } catch {
    return blank();
  }
}
export const label = (s: string) =>
  s
    .split("-")
    .map((x) => x[0].toUpperCase() + x.slice(1))
    .join(" ");
export const fmt = (n: number) =>
  Number.isFinite(n)
    ? n.toLocaleString("ru-RU", { maximumFractionDigits: 2 })
    : "—";
export const time = (ms: number) => fmt(ms / 60000) + " мин";
export const equal = (a: any, b: any) =>
  JSON.stringify(a) === JSON.stringify(b);
