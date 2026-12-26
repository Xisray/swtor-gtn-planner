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
export type Counts = Record<string, number>;
export type Selection = { skills: Counts; known: string[] };
export const initialSkills = (): Counts => ({
  artifice: 700,
  archaeology: 700,
  "treasure-hunting": 700,
});
export const columns = {
  name: "Предмет",
  skill: "Профессия",
  grade: "Грейд",
  price: "GTN / шт.",
  sold: "Продано / 7 дн.",
  each: "Прибыль / шт.",
  hour: "Прибыль / ч",
};
export type SortField = keyof typeof columns;
export type SortRule = { field: SortField; desc: boolean };
export const defaults = {
  query: "",
  grades: [] as number[],
  min: "",
  sold: "",
  sort: { field: "each", desc: true } as SortRule,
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
  rewardText?: string;
  locked: boolean;
};
export type Item = {
  id: string;
  name: string;
  icon?: string;
  kind?: string;
  quality?: number;
  grade?: number;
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
export function available(j: Job, h: Selection) {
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
export function calculator(d: Base, h: Selection, fee: string) {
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
  function calculate(j: Job, id: string, qty: number, unit = false) {
    const state = {
      cash: 0,

      ms: 0,
      launch: 0,

      left: {} as Counts,
      need: {} as Counts,
      buy: {} as Counts,
      error: "",
    };
    let output = qty;
    function finish(s: typeof state) {
      const cost = s.cash,
        profit = output * sale(id) - cost;
      const error =
        s.error ||
        (!Number.isFinite(sale(id))
          ? "Недостаточно данных GTN"
          : !s.ms
            ? "Нет времени работы"
            : "");
      return {
        ...s,
        j,
        id,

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
      return finish(state);
    }
    const runs = Math.ceil(qty / j.quantity);
    output = runs * j.quantity;
    state.ms = runs * j.timeMs;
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
    if (cyclic.has(id)) state.error = "Цикл в составе";
    // A fractional relaxation gives a lower bound for all unprocessed branches.
    // Ignore lot limits to avoid pruning a cheaper plan.
    const floor: Counts = {};
    for (const k of [...order].reverse()) {
      let low = d.market[k]?.price > 0 ? d.market[k].price : Infinity;

      for (const sub of jobs(k)) {
        if (sub.itemId) {
          const value = sub.materials.reduce(
            (n, a) => n + (floor[a.id] ?? 0) * a.quantity,
            0,
          );
          low = Math.min(low, value / sub.quantity);
        } else {
          const m = mission(sub, k);
          if (Number.isFinite(m.share)) low = Math.min(low, m.share / m.yieldN);
        }
      }
      floor[k] = Number.isFinite(low) ? low : 0;
    }
    let best: typeof state | undefined, failed: typeof state | undefined;
    const score = (s: typeof state) => s.cash;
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
      const missing = need,
        p = d.market[k],
        limit = !p?.price ? 0 : Math.min(p.quantity, missing);
      const fork = () => ({
        ...s,

        need: { ...s.need },
        buy: { ...s.buy },
        left: { ...s.left },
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
          (limit ? "На GTN только " + limit + " из " + missing : reason);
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
  const grades = resolveGrades(d);
  const hints = missionHints(d, grades);
  const routes = acquisition(h, by, hints);
  const cache = new Map<string, ReturnType<typeof calculate>[]>();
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
      if (f.grades.length && !f.grades.includes(grades[id]?.value ?? 0))
        continue;
      if (+f.sold > (p?.sold7d || 0)) continue;
      if (!cache.has(id))
        cache.set(
          id,
          jobs(id).map((j) => calculate(j, id, 1, true)),
        );
      const options = cache.get(id)!.slice();
      const rank = (a: (typeof options)[number]) =>
        a.error ? -Infinity : f.sort.field === "hour" ? a.hour : a.each;
      options.sort((a, b) => rank(b) - rank(a));
      const a = options[0];
      if (!a || (!a.error && f.min !== "" && a.each < +f.min)) continue;
      result.push({
        a,
        options,
        name: item?.name || id,
        skill: a.j.skill,
        grade: grades[id]?.value,
        price: p?.price,
        sold: p?.sold7d,
        each: a.each,
        hour: a.hour,
      });
    }
    return result.sort((x, y) => {
      const incomplete = Number(!!x.a.error) - Number(!!y.a.error);
      if (incomplete) return incomplete;
      const { field, desc } = f.sort;
      const a = x[field],
        b = y[field];
      if (typeof a === "string" && typeof b === "string") {
        const diff = a.localeCompare(b, "en", {
          numeric: true,
          sensitivity: "base",
        });
        if (diff) return desc ? -diff : diff;
      } else if (typeof a !== "string" && typeof b !== "string") {
        if (Number.isFinite(a) !== Number.isFinite(b))
          return Number.isFinite(a) ? -1 : 1;
        if (Number.isFinite(a) && a !== b) return desc ? b! - a! : a! - b!;
      }
      return x.a.id.localeCompare(y.a.id);
    });
  }
  return {
    by,
    sale,
    calculate,
    mission,
    rows,
    quote,
    grades,
    hints,
    routes,
  };
}

export type Grade = { value: number; source: string; estimated: boolean };
export function resolveGrades(d: Base) {
  const result: Record<string, Grade> = {};
  const levels = new Map<number, number>();
  const observed = new Map<string, Set<number>>();
  const recipes: Job[] = [];
  function vote(map: Map<string, Set<number>>, id: string, g: number) {
    if (!map.has(id)) map.set(id, new Set());
    map.get(id)!.add(g);
  }
  function put(id: string, value: number, source: string, estimated = false) {
    if (value > 0 && !result[id]) result[id] = { value, source, estimated };
  }
  for (const x of Object.values(d.items)) {
    if (x.grade) put(x.id, x.grade, "Грейд предмета");
    const explicit = x.name?.match(/\bGrade\s+(\d+)\b/i);
    if (explicit) put(x.id, Number(explicit[1]), "Из названия предмета");
  }
  for (const j of Object.values(d.jobs)) {
    if (j.itemId) {
      recipes.push(j);
      if (j.grade) vote(observed, j.itemId, j.grade);
    } else if (j.grade) {
      levels.set(
        j.grade,
        Math.min(levels.get(j.grade) ?? Infinity, j.skillLevel),
      );
      for (const r of j.normal) vote(observed, r.id, j.grade);
    }
  }
  for (const [id, set] of observed)
    if (set.size === 1) put(id, [...set][0], "Грейд источника");
  const thresholds = [...levels].sort((a, b) => b[1] - a[1]);
  const fromSkill = new Map<string, Set<number>>();
  for (const j of recipes) {
    const g = thresholds.find(([, min]) => j.skillLevel >= min)?.[0];
    if (g) vote(fromSkill, j.itemId!, g);
  }
  // Only inherit a grade when the known ingredients agree.
  for (let round = 0; round < 8; round++) {
    const candidates = new Map<string, Set<number>>();
    for (const j of recipes)
      if (!result[j.itemId!]) {
        const known = j.materials
          .map((a) => result[a.id]?.value)
          .filter(Boolean);
        if (known.length >= Math.ceil(j.materials.length / 2))
          for (const g of known) vote(candidates, j.itemId!, g);
      }
    let changed = false;
    for (const [id, set] of candidates)
      if (set.size === 1) {
        put(id, [...set][0], "По грейдам ингредиентов", true);
        changed = true;
      }
    if (!changed) break;
  }
  for (const [id, set] of fromSkill)
    if (set.size === 1)
      put(id, [...set][0], "По требуемому навыку и порогам миссий", true);
  const usages = new Map<string, Set<number>>();
  for (const j of recipes) {
    const g = result[j.itemId!]?.value;
    if (g) for (const a of j.materials) vote(usages, a.id, g);
  }
  for (const [id, set] of usages)
    if (set.size === 1 && !observed.has(id))
      put(id, [...set][0], "По рецептам с этим материалом", true);
  return result;
}

const families: Record<string, string> = {
  "Power Crystal": "Power Crystals",
  "Color Crystal": "Color Crystals",
  "Artifact Fragment": "Artifact Fragments",
  Gemstone: "Gemstones",
  "Scavenged Metal": "Scavenged Metals",
  "Scavenged Compound": "Scavenged Compounds",
  "Sliced Tech Part": "Sliced Tech Parts",
  "Luxury Fabric": "Luxury Fabrics",
  "Underworld Metal": "Underworld Metals",
  "Researched Compound": "Researched Compounds",
  "Biochemical Sample": "Biochemical Samples",
  "Biochemical Compound": "Biochemical Compounds",
  "Medical Supplies": "Medical Supplies",
  "Medical Equipment": "Medical Equipment",
};
export function category(x?: Item) {
  return x?.kind ? families[x.kind] || x.kind : "";
}

// A reward description can suggest a source but cannot establish normal yield.
export function missionHints(d: Base, grades: Record<string, Grade>) {
  const candidates: Record<string, Job[]> = {};
  const indexed: Record<number, Job[]> = {};
  for (const j of Object.values(d.jobs)) {
    if (j.itemId || !j.rewardText || !j.grade || j.normal.length) continue;
    (indexed[j.grade] ??= []).push(j);
  }
  for (const item of Object.values(d.items)) {
    const grade = grades[item.id]?.value;
    if (!grade || !indexed[grade]) continue;
    const type = families[item.kind || ""];
    for (const j of indexed[grade]) {
      const reward = j
        .rewardText!.replace(/^.*?Grade\s+\d+(?: and \d+)?[ :]+/i, "")
        .replace(/\.$/, "")
        .trim();
      const direct =
        reward === item.name ||
        (item.kind === "Crafting Material" && item.name.endsWith(" " + reward));
      const family =
        type &&
        (reward.includes(type) ||
          (type === "Power Crystals" &&
            reward === "Crystals and Artifact Fragments") ||
          (type === "Luxury Fabrics" &&
            /Underworld (?:Metals and )?Fabrics/.test(reward)));
      if (direct || family) (candidates[item.id] ??= []).push(j);
    }
  }
  return candidates;
}
export type Route = {
  job: Job;
  runs: number;
  ms: number;
  cost: number;
  partial: boolean;
  estimated: boolean;
  restricted: boolean;
  missing: number;
  childrenMs: number;
  childrenCost: number;
};
function acquisition(
  h: Selection,
  by: Record<string, Job[]>,
  hints: Record<string, Job[]>,
) {
  function choices(id: string, n: number): Route[] {
    const routes = [...(by[id] || []), ...(hints[id] || [])].map((job) => {
      const amount = job.itemId
        ? job.quantity
        : job.normal
            .filter((x) => x.id === id)
            .reduce((s, r) => s + expected(r), 0);
      const estimated = !(amount > 0);
      const runs = estimated ? 1 : Math.ceil(n / amount);
      return {
        job,
        runs,
        ms: job.timeMs * runs,
        cost: job.itemId ? 0 : job.cost * runs,
        partial: estimated,
        estimated,
        restricted: !!available(job, h),
        missing: 0,
        childrenMs: 0,
        childrenCost: 0,
      };
    });
    return routes.sort(
      (a, b) =>
        Number(!!available(a.job, h)) - Number(!!available(b.job, h)) ||
        Number(a.estimated) - Number(b.estimated) ||
        a.cost - b.cost ||
        a.ms - b.ms,
    );
  }
  // Pool demand for shared subcomponents before rounding runs. Unknown yields
  // contribute only one illustrative launch and flag the entire chain.
  function total(root: Route) {
    if (!root.job.itemId) return root;
    const demand: Counts = {},
      order: string[] = [],
      seen = new Set<string>(),
      active = new Set([root.job.itemId]);
    const chosen = new Map<string, Job>();
    let missing = 0,
      partial = false,
      restricted = root.restricted,
      childrenMs = 0,
      childrenCost = 0;
    function visit(k: string) {
      if (active.has(k)) {
        partial = true;
        missing++;
        return;
      }
      if (seen.has(k)) return;
      seen.add(k);
      active.add(k);
      const j = choices(k, 1)[0]?.job;
      if (j?.itemId) {
        chosen.set(k, j);
        for (const a of j.materials) visit(a.id);
      }
      active.delete(k);
      order.push(k);
    }
    for (const a of root.job.materials) {
      visit(a.id);
      sum(demand, a.id, a.quantity * root.runs);
    }
    if (!root.job.materials.length) {
      missing++;
      partial = true;
    }
    for (const k of order.reverse()) {
      const q = demand[k];
      if (!q) continue;
      const recipe = chosen.get(k);
      const options = choices(k, q);
      const route = recipe ? options.find((r) => r.job === recipe) : options[0];
      if (!route || (route.job.itemId && !route.job.materials.length)) {
        partial = true;
        missing++;
        continue;
      }
      childrenMs += route.ms;
      childrenCost += route.cost;
      partial ||= route.partial;
      restricted ||= route.restricted;
      if (route.job.itemId)
        for (const a of route.job.materials)
          sum(demand, a.id, a.quantity * route.runs);
    }
    return {
      ...root,
      restricted,
      childrenMs,
      childrenCost,
      partial,
      missing,
      ms: root.ms + childrenMs,
      cost: root.cost + childrenCost,
    };
  }
  return (id: string, n: number) => choices(id, n).map(total);
}
