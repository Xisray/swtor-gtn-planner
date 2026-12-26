import { useState } from "react";
import {
  available,
  expected,
  modes,
  type Hero,
  type Base,
  type Job,
  type calculator,
  type Plan,
  type Counts,
} from "./engine";
import { fmt, time, label } from "./model";
import { Icon } from "./ui";
export type Context = {
  d: Base;
  h: Hero;
  calc: ReturnType<typeof calculator>;
  save: (h: Hero) => void;
  edit: (k: string) => void;
  open: (id: string) => void;
};
export function ItemLink({
  d,
  open,
  id,
}: {
  d: Base;
  open: (id: string) => void;
  id: string;
}) {
  return (
    <button className="item" onClick={() => open(id)}>
      <Icon item={d.items[id]} />
      {d.items[id]?.name || id}
    </button>
  );
}
export function Card(
  c: Context & { id: string; stock: boolean; toggle: () => void; fee: string },
) {
  const { d, h, calc, save, id, open, edit } = c;
  const [qty, set] = useState(1),
    [limits, limit] = useState<string[]>([]),
    [preview, review] = useState<Plan>();
  const link = (k: string) => <ItemLink d={d} open={open} id={k} />;
  const price = (k: string, n: number) => {
    const p = d.market[k];
    return (
      <>
        GTN {fmt(p?.price)} × {fmt(n)} = {fmt(p?.price * n)} · доступно{" "}
        {fmt(p?.quantity || 0)}
        {p?.quantity < n && " · частично за " + fmt(p.price * p.quantity)}
      </>
    );
  };
  function source(j: Job) {
    return (
      <div className="line">
        <strong>{j.name}</strong> {label(j.skill)} · Грейд {j.grade ?? "—"} ·
        Навык {j.skillLevel} · {available(j, h) || "Доступно"}
        <button onClick={() => edit("job:" + j.id)}>Правка</button>
      </div>
    );
  }
  function ingredients(j: Job, runs: number, path: string[]): React.ReactNode {
    return j.materials.map(({ id: k, quantity }, i) => {
      const n = quantity * runs;
      return (
        <details key={i}>
          <summary>
            {link(k)} × {n} · {price(k, n)}
          </summary>
          <p>На складе {h.stock[k] || 0}</p>
          {!path.includes(k) &&
            (calc.by[k] || []).map((s) => (
              <section key={s.id}>
                {source(s)}
                {s.itemId ? (
                  <>
                    {Math.ceil(n / s.quantity)} изг. ·{" "}
                    {time(s.timeMs * Math.ceil(n / s.quantity))} ·{" "}
                    {available(s, h)
                      ? "В расчёте только GTN и склад"
                      : [1, 2, 3].map((m) => {
                          const a = calc.plan(s, k, n, m);
                          return (
                            <p key={m}>
                              {modes[m]} · {a.error || fmt(a.cost)} ·{" "}
                              {time(a.ms)}
                            </p>
                          );
                        })}
                    {ingredients(s, Math.ceil(n / s.quantity), [...path, k])}
                  </>
                ) : (
                  <>
                    {s.cost} кр. · {time(s.timeMs)} · ожидается{" "}
                    {fmt(calc.mission(s, k).yieldN)} ·{" "}
                    {fmt(Math.ceil(n / calc.mission(s, k).yieldN))} запусков
                  </>
                )}
              </section>
            ))}
        </details>
      );
    });
  }
  function constrain(j: Job, mode: number) {
    if (!limits.length) return qty;
    // Evaluate consumption with the selected stocks treated as binding supplies.
    const rich = {
      ...h.stock,
      ...Object.fromEntries(limits.map((k) => [k, Number.MAX_SAFE_INTEGER])),
    };
    const solver = calculatorForLimits(rich);
    let lo = 0,
      hi = Math.ceil(qty / j.quantity);
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2),
        p = solver.plan(j, id, mid * j.quantity, mode);
      if (
        limits.every((k) => (p.used[k] || p.need[k] || 0) <= (h.stock[k] || 0))
      )
        lo = mid;
      else hi = mid - 1;
    }
    return lo * j.quantity;
  }
  function calculatorForLimits(stock: Counts) {
    return makeCalculator(d, { ...h, stock }, c.fee, true);
  }
  function variant(j: Job, m: number) {
    const n = j.itemId ? constrain(j, m) : qty;
    if (!n) return <p key={m}>{modes[m]} · Недостаточно выбранных запасов</p>;
    const a = calc.plan(j, id, n, m);
    return (
      <section key={m}>
        <div className="line">
          <strong>{modes[m]}</strong>
          <b className={a.profit >= 0 ? "good" : "bad"}>{fmt(a.profit)} кр.</b>
          {a.error && <span className="bad">{a.error}</span>}
        </div>
        <p>
          Выпуск {fmt(a.output)} / продано за неделю {fmt(d.market[id]?.sold7d)}{" "}
          · {time(a.ms)} · {fmt(a.each)} кр./шт. · {fmt(a.hour)} кр./ч
        </p>
        <p>
          Расходы {fmt(a.cash)} · Запасы {fmt(a.value)} · Всего {fmt(a.cost)} ·
          Полная сумма запусков {fmt(a.launch)}
        </p>
        <details>
          <summary>План работ и закупок</summary>
          {a.steps.map((s, i) => (
            <p key={i}>
              {s.job.name} × {s.runs} · {time(s.runs * s.job.timeMs)} ·{" "}
              {fmt(s.cost)} кр.
            </p>
          ))}
          {Object.entries(a.need).map(([k, q]) => (
            <div className="line" key={k}>
              {link(k)} Нужно {fmt(q)} · Со склада {a.used[k] || 0} · Получить{" "}
              {fmt(q - (a.used[k] || 0))} · GTN {a.buy[k] || 0} за{" "}
              {fmt((d.market[k]?.price || 0) * (a.buy[k] || 0))} · Остаток{" "}
              {fmt(a.left[k] || 0)}
            </div>
          ))}
        </details>
        {j.itemId &&
          (!a.error ||
            a.error === "Нет оценки запасов" ||
            a.error === "Недостаточно данных GTN") && (
            <button onClick={() => review(a)}>Применить к складу</button>
          )}
      </section>
    );
  }
  if (preview) {
    const after = { ...h.stock };
    const keys = new Set([
      ...Object.keys(preview.used),
      ...Object.keys(preview.left),
      id,
    ]);
    for (const k of keys)
      after[k] =
        (after[k] || 0) -
        (preview.used[k] || 0) +
        (k === id ? preview.output : Math.floor(preview.left[k] || 0));
    return (
      <>
        <h3>Проверка склада</h3>
        <p>Дробный ожидаемый остаток миссии округляется вниз.</p>
        {[...keys].map((k) => (
          <p key={k}>
            {link(k)} {h.stock[k] || 0} − {preview.used[k] || 0} → {after[k]}
          </p>
        ))}
        <button onClick={() => review(undefined)}>Отмена</button>{" "}
        <button
          className="primary"
          onClick={() => {
            save({ ...h, stock: after });
            review(undefined);
          }}
        >
          Подтвердить
        </button>
      </>
    );
  }
  const sources = calc.by[id] || [];
  const materials = new Set<string>();
  function collect(k: string) {
    for (const j of calc.by[k] || [])
      if (!available(j, h))
        for (const a of j.materials)
          if (!materials.has(a.id)) {
            materials.add(a.id);
            collect(a.id);
          }
  }
  collect(id);
  return (
    <>
      <div className="line">
        <Icon item={d.items[id]} />
        {id}
        <button onClick={() => edit("item:" + id)}>Правка предмета</button>
        <button onClick={() => edit("job:new:" + id)}>+ Рецепт</button>
      </div>
      <p>
        {price(id, 1)} · Выручка {fmt(calc.sale(id))}{" "}
        {c.fee === ""
          ? "до комиссии · прибыль предварительная"
          : "после комиссии"}{" "}
        {!Number.isFinite(calc.sale(id)) && "· Недостаточно данных о продаже"}
      </p>
      <div className="line">
        <label>
          Партия
          <input
            type="number"
            min={1}
            max={10000}
            value={qty}
            onChange={(e) =>
              set(Math.min(10000, Math.max(1, Math.floor(+e.target.value))))
            }
          />
        </label>
        <label>
          На складе
          <input
            type="number"
            min={0}
            value={h.stock[id] || 0}
            onChange={(e) =>
              save({
                ...h,
                stock: {
                  ...h.stock,
                  [id]: Math.max(0, Math.floor(+e.target.value)),
                },
              })
            }
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={c.stock}
            onChange={() => {
              limit([]);
              c.toggle();
            }}
          />{" "}
          Использовать склад
        </label>
      </div>
      {c.stock && !!materials.size && (
        <details>
          <summary>Ограничить партию запасом</summary>
          {[...materials].map((k) => (
            <div key={k}>
              <input
                type="checkbox"
                checked={limits.includes(k)}
                onChange={(e) =>
                  limit(
                    e.target.checked
                      ? [...limits, k]
                      : limits.filter((x) => x !== k),
                  )
                }
              />
              {link(k)} × {h.stock[k] || 0}
            </div>
          ))}
        </details>
      )}
      {sources.map((j) => (
        <article key={j.id}>
          {source(j)}
          {j.itemId ? (
            <>
              <p>
                За изготовление {j.quantity} шт. · {time(j.timeMs)}
              </p>
              {ingredients(j, Math.ceil(qty / j.quantity), [id])}
              {!available(j, h) && [1, 2, 3].map((m) => variant(j, m))}
            </>
          ) : (
            <>
              <p>
                Запуск {j.cost} кр. · {time(j.timeMs)} · Прибыль всей миссии{" "}
                {fmt(calc.mission(j, id).total - j.cost)}
              </p>
              {j.normal.map((r, i) => {
                const m = calc.mission(j, r.id);
                return (
                  <p key={i}>
                    {link(r.id)} {r.amount} · {r.percent} · В среднем{" "}
                    {fmt(expected(r))} · Доля затрат {fmt(m.share)} · Прибыль{" "}
                    {fmt(m.yieldN * calc.sale(r.id) - m.share)}
                  </p>
                );
              })}
              {!available(j, h) && variant(j, 4)}
            </>
          )}
        </article>
      ))}
    </>
  );
}
import { calculator as makeCalculator } from "./engine";
