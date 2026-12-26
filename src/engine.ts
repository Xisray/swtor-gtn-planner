export const groups = {
  Crafting: [
    "artifice",
    "synthweaving",
    "armormech",
    "armstech",
    "cybertech",
    "biochem",
  ],
  Gathering: ["archaeology", "bioanalysis", "scavenging", "slicing"],
  Missions: [
    "treasure-hunting",
    "investigation",
    "diplomacy",
    "underworld-trading",
  ],
};
export const skills = Object.values(groups).flat();
export const modes = [
  "Лучший",
  "Покупка",
  "Своими силами",
  "Смешанный",
  "Миссии",
];
export type Counts = Record<string, number>;
export type Hero = {
  name: string;
  skills: Counts;
  known: string[];
  stock: Counts;
  presets: Record<string, Filters>;
};
export const columns = {
  sold: "Продано / 7 дн.",
  each: "Прибыль / шт.",
  hour: "Прибыль / ч",
};
export type SortField = keyof typeof columns;
export type SortRule = { field: SortField; desc: boolean };
export type Choices = Record<string, "buy" | "work" | "auto">;
export const defaults = {
  query: "",
  group: "Все",
  min: "",
  sold: "",
  sort: [{ field: "each", desc: true }] as SortRule[],
  stock: false,
};
export type Filters = typeof defaults;
export type Reward = { id: string; amount: string; percent: string };
export type Job = {
  id: string;
  name: string;
  skill: string;
  skillLevel: number;
  grade?: number;
  timeMs: number;
  quantity: number;
  itemId?: string;
  materials: { id: string; quantity: number }[];
  normal: Reward[];
  cost: number;
  locked: boolean;
};
export type Item = {
  id: string;
  name: string;
  icon?: string;
  quality?: number;
};
export type Price = {
  item: string;
  price: number;
  median7d: number;
  sold7d: number;
  quantity: number;
};
export type Base = {
  items: Record<string, Item>;
  jobs: Record<string, Job>;
  market: Record<string, Price>;
  asOf: number;
  patch: string;
  offline: boolean;
};
export const sum = (c: Counts, k: string, n: number) => {
  c[k] = (c[k] || 0) + n;
};
export function net(p: Price | undefined, fee: string) {
  return p && p.price > 0 && p.median7d > 0 && p.sold7d > 0
    ? Math.min(p.price, p.median7d) * (1 - Number(fee) / 100)
    : NaN;
}
export function expected(r: Reward) {
  const [a, b = a] = r.amount.split(/[-–—]/).map(Number);
  const p = Number(r.percent.replace("%", "").replace(",", "."));
  return a >= 0 && b >= a && p >= 0 && p <= 100 ? ((a + b) * p) / 200 : NaN;
}
export function available(j: Job, h: Hero) {
  if (!Object.hasOwn(h.skills, j.skill)) return "Другая профессия";
  if (h.skills[j.skill] < j.skillLevel) return "Недостаточно навыка";
  if (j.locked && !h.known.includes(j.id)) return "Не изучено";
  return "";
}
export function index(d: Base) {
  const by: Record<string, Job[]> = {};
  for (const j of Object.values(d.jobs)) {
    for (const id of new Set(j.itemId ? [j.itemId] : j.normal.map((r) => r.id)))
      (by[id] ??= []).push(j);
  }
  return by;
}
export function calculator(d: Base, h: Hero, fee: string, stock: boolean) {
  const by = index(d),
    sale = (id: string) => net(d.market[id], fee);
  const unlocked = new Map<string, Job[]>();
  function jobs(id: string) {
    if (!unlocked.has(id))
      unlocked.set(
        id,
        (by[id] || []).filter((j) => !available(j, h)),
      );
    return unlocked.get(id)!;
  }
  function mission(j: Job, id: string) {
    const outputs: Counts = {};
    for (const r of j.normal) sum(outputs, r.id, expected(r));
    const total = Object.entries(outputs).reduce(
      (a, [k, n]) => a + sale(k) * n,
      0,
    );
    const yieldN = outputs[id];
    const share =
      total > 0 && yieldN > 0 ? (j.cost * sale(id) * yieldN) / total : NaN;
    return { yieldN, share, total, outputs };
  }
  function plan(
    j: Job,
    id: string,
    qty: number,
    mode: number,
    unit = false,
    limits: string[] = [],
    choices: Choices = {},
  ) {
    const state = {
      cash: 0,
      value: 0,
      ms: 0,
      launch: 0,
      used: {} as Counts,
      left: {} as Counts,
      need: {} as Counts,
      buy: {} as Counts,
      steps: [] as { job: Job; runs: number; id: string; cost: number }[],
      error: "",
      exhausted: false,
    };
    let output = qty;
    function finish(s: typeof state) {
      const cost = s.cash + s.value,
        profit = output * sale(id) - cost;
      const error =
        s.error ||
        (!Number.isFinite(s.value)
          ? "Нет оценки запасов"
          : !Number.isFinite(sale(id))
            ? "Недостаточно данных GTN"
            : !s.ms
              ? "Нет времени работы"
              : "");
      return {
        ...s,
        j,
        id,
        mode,
        output,
        cost,
        error,
        profit: error ? NaN : profit,
        each: error ? NaN : profit / output,
        hour: error ? NaN : (profit * 3600000) / s.ms,
      };
    }
    if (!j.itemId) {
      const m = mission(j, id),
        n = unit ? 1 : Math.ceil(qty / m.yieldN);
      output = n * m.yieldN;
      state.cash = n * m.share;
      state.launch = n * j.cost;
      state.ms = j.timeMs * n;
      if (!Number.isFinite(state.cash)) state.error = "Неизвестны доли наград";
      state.steps.push({ job: j, runs: n, id, cost: state.cash });
      return finish(state);
    }
    const runs = Math.ceil(qty / j.quantity);
    output = runs * j.quantity;
    state.ms = runs * j.timeMs;
    state.steps.push({ job: j, runs, id, cost: 0 });
    if (!j.materials.length) state.error = "Нет состава";
    // Parents precede children so shared demand is pooled before consuming inventory.
    const order: string[] = [],
      seen = new Set([id]),
      active = new Set([id]),
      cyclic = new Set<string>();
    function visit(k: string) {
      if (active.has(k)) cyclic.add(k);
      if (seen.has(k)) return;
      seen.add(k);
      active.add(k);
      if (mode !== 1)
        for (const job of jobs(k))
          if (job.itemId) for (const a of job.materials) visit(a.id);
      active.delete(k);
      order.push(k);
    }
    for (const a of j.materials) {
      sum(state.need, a.id, runs * a.quantity);
      visit(a.id);
    }
    order.reverse();
    for (const k of limits) {
      if ((state.need[k] || 0) > (h.stock[k] || 0)) {
        state.exhausted = true;
        state.error = "Ограничение склада · " + (d.items[k]?.name || k);
        return finish(state);
      }
    }
    if (cyclic.has(id)) state.error = "Цикл в составе";
    // A fractional relaxation gives a lower bound for all unprocessed branches.
    // Ignore lot limits and allow free stock to avoid pruning a cheaper plan.
    const floor: Counts = {};
    for (const k of [...order].reverse()) {
      let low =
        mode !== 2 && d.market[k]?.price > 0 ? d.market[k].price : Infinity;
      if (stock && h.stock[k]) low = 0;
      if (mode !== 1)
        for (const sub of jobs(k)) {
          if (sub.itemId) {
            const value = sub.materials.reduce(
              (n, a) => n + (floor[a.id] ?? 0) * a.quantity,
              0,
            );
            low = Math.min(low, value / sub.quantity);
          } else {
            const m = mission(sub, k);
            if (Number.isFinite(m.share))
              low = Math.min(low, m.share / m.yieldN);
          }
        }
      floor[k] = Number.isFinite(low) ? low : 0;
    }
    let best: typeof state | undefined, failed: typeof state | undefined;
    const score = (s: typeof state) => s.cash + s.value;
    function walk(i: number, s: typeof state) {
      if (best && score(s) >= score(best)) return;
      if (best) {
        let bound = score(s);
        for (let n = i; n < order.length; n++)
          bound += (s.need[order[n]] || 0) * floor[order[n]];
        if (bound >= score(best) - 1e-8) return;
      }
      if (i === order.length) {
        if (!best || !Number.isFinite(score(best)) || score(s) < score(best))
          best = s;
        return;
      }
      const k = order[i],
        need = s.need[k] || 0;
      if (!need) return walk(i + 1, s);
      const held = stock ? Math.min(h.stock[k] || 0, need) : 0;
      if (held) {
        s.used[k] = held;
        s.value += held * sale(k);
      }
      const missing = need - held;
      if (!missing) return walk(i + 1, s);
      if (limits.includes(k)) {
        s.error = "Ограничение склада · " + (d.items[k]?.name || k);
        s.exhausted = true;
        if (!failed || failed.exhausted) failed = s;
        return;
      }
      const method = mode === 3 ? choices[k] : undefined;
      const p = d.market[k],
        limit =
          method === "work" || mode === 2 || !p?.price
            ? 0
            : Math.min(p.quantity, missing);
      const fork = () => ({
        ...s,
        used: { ...s.used },
        need: { ...s.need },
        buy: { ...s.buy },
        left: { ...s.left },
        steps: [...s.steps],
      });
      function buy(t: typeof state, q: number) {
        if (q) {
          t.buy[k] = q;
          t.cash += q * p.price;
        }
      }
      // Leaf purchases and missions never change downstream demand.
      const leaf = !jobs(k).some((x) => x.itemId);
      let cheapest: typeof state | undefined;
      function next(t: typeof state) {
        if (!leaf) return walk(i + 1, t);
        if (
          !cheapest ||
          t.cash < cheapest.cash ||
          (t.cash === cheapest.cash && t.ms < cheapest.ms)
        )
          cheapest = t;
      }
      if (limit === missing) {
        const t = fork();
        buy(t, limit);
        next(t);
      }
      let reason = "Нет доступной работы";
      if (mode !== 1 && method !== "buy")
        for (const sub of jobs(k)) {
          if (
            sub.itemId &&
            (!sub.materials.length ||
              cyclic.has(k) ||
              sub.materials.some((a) => a.id === id))
          ) {
            reason = "Нет состава или цикл";
            continue;
          }
          const m = sub.itemId ? null : mission(sub, k);
          if (m && !Number.isFinite(m.share)) {
            reason = "Неизвестны доли наград";
            continue;
          }
          const yieldN = m?.yieldN ?? sub.quantity;
          if (!(yieldN > 0)) continue;
          const max = Math.ceil(missing / yieldN);
          const min = Math.max(1, Math.ceil((missing - limit) / yieldN));
          const unitCost = m
            ? m.share
            : sub.materials.reduce((n, a) => n + floor[a.id] * a.quantity, 0);
          const preferWork = unitCost < yieldN * (p?.price || 0);
          for (let offset = 0; offset <= max - min; offset++) {
            const n = preferWork ? max - offset : min + offset;
            const q = Math.max(0, Math.ceil(missing - n * yieldN - 1e-9));
            if (q > limit) continue;
            const cost = (m?.share || 0) * n;
            if (cheapest && s.cash + cost + q * (p?.price || 0) > cheapest.cash)
              continue;
            if (best && score(s) + cost + q * (p?.price || 0) >= score(best))
              continue;
            const t = fork();
            buy(t, q);
            t.cash += cost;
            t.ms += sub.timeMs * n;
            t.launch += m ? sub.cost * n : 0;
            t.steps.push({ job: sub, runs: n, id: k, cost });
            if (!m)
              for (const a of sub.materials) sum(t.need, a.id, a.quantity * n);
            const extra = n * yieldN + q - missing;
            if (extra > 1e-8) t.left[k] = extra;
            next(t);
          }
        }
      if (cheapest) walk(i + 1, cheapest);
      if (!best && !failed) {
        buy(s, limit);
        s.error =
          (d.items[k]?.name || k) +
          " · " +
          (mode === 1 || method === "buy"
            ? "GTN " + limit + "/" + missing + " за " + limit * (p?.price || 0)
            : reason);
        failed = s;
      }
    }
    walk(0, state);
    return finish(best ?? failed ?? state);
  }
  function quote(j: Job, qty: number) {
    const need: Counts = {};
    for (const a of j.materials)
      sum(need, a.id, Math.ceil(qty / j.quantity) * a.quantity);
    let full = 0,
      partial = 0,
      missing = 0;
    for (const [k, q] of Object.entries(need)) {
      const p = d.market[k],
        price = p?.price > 0 ? p.price : 0,
        available = price ? Math.min(q, p.quantity) : 0;
      full += price * q;
      partial += available * price;
      missing += q - available;
      if (!price) full = NaN;
    }
    return { full: j.materials.length ? full : NaN, partial, missing };
  }
  function rows(f: Filters) {
    const result = [];
    for (const id of Object.keys(by)) {
      const p = d.market[id],
        item = d.items[id];
      if (
        f.query &&
        !((item?.name || "") + " " + id)
          .toLowerCase()
          .includes(f.query.toLowerCase())
      )
        continue;
      if (+f.sold > (p?.sold7d || 0)) continue;
      const options = jobs(id)
        .filter(
          (j) =>
            f.group === "Все" ||
            groups[f.group as keyof typeof groups]?.includes(j.skill),
        )
        .flatMap((j) =>
          j.itemId
            ? [1, 2, 3].map((m) => plan(j, id, 1, m))
            : [plan(j, id, 1, 4, true)],
        );
      const rank = (a: (typeof options)[number]) =>
        a.error
          ? -Infinity
          : f.sort.find((r) => r.field !== "sold")?.field === "hour"
            ? a.hour
            : a.each;
      options.sort((a, b) => rank(b) - rank(a));
      const a = options[0];
      if (!a || (!a.error && f.min !== "" && a.each < +f.min)) continue;
      result.push({ a, options, sold: p?.sold7d });
    }
    return result.sort((x, y) => {
      const incomplete = Number(!!x.a.error) - Number(!!y.a.error);
      if (incomplete) return incomplete;
      for (const { field, desc } of f.sort) {
        const a = field === "sold" ? x.sold : x.a[field],
          b = field === "sold" ? y.sold : y.a[field];
        if (Number.isFinite(a) !== Number.isFinite(b))
          return Number.isFinite(a) ? -1 : 1;
        if (Number.isFinite(a) && a !== b) return desc ? b - a : a - b;
      }
      return x.a.id.localeCompare(y.a.id);
    });
  }
  return { by, sale, plan, mission, rows, quote };
}
export type Plan = ReturnType<ReturnType<typeof calculator>["plan"]>;
