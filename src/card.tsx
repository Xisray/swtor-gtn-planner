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
  type Choices,
} from "./engine";
import { fmt, time, label } from "./model";
import { Icon } from "./ui";
export type Draft = {
  qty: number;
  limits: string[];
  plans: Record<string, { mode: number; choices: Choices }>;
};
export type Context = {
  draft: Draft;
  updateDraft: (data: Partial<Draft>) => void;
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
  const { plans, qty, limits } = c.draft;
  const setPlans = (plans: Draft["plans"]) => c.updateDraft({ plans });
  const set = (qty: number) => c.updateDraft({ qty });
  const limit = (limits: string[]) => c.updateDraft({ limits });
  const [preview, review] = useState<Plan>();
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
  function constrain(j: Job, mode: number, choices: Choices) {
    if (!limits.length) return qty;
    let lo = 0,
      hi = Math.ceil(qty / j.quantity);
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2),
        p = calc.plan(j, id, mid * j.quantity, mode, false, limits, choices);
      if (!p.exhausted) lo = mid;
      else hi = mid - 1;
    }
    return lo * j.quantity;
  }
  function variant(j: Job) {
    const { mode, choices } = plans[j.id] ?? {
      mode: j.itemId ? 3 : 4,
      choices: {},
    };
    const selectMode = (mode: number, choices: Choices = {}) =>
      setPlans({ ...plans, [j.id]: { mode, choices } });
    const variants = (j.itemId ? [3, 1, 2] : [4]).map((m) => {
      const prefs = m === 3 ? choices : {};
      const n = j.itemId ? constrain(j, m, prefs) : qty;
      return { m, a: n ? calc.plan(j, id, n, m, false, limits, prefs) : null };
    });
    const a = variants.find((x) => x.m === mode)!.a;
    const quote = calc.quote(j, a?.output || qty);
    const ready = (x: Plan) =>
      !x.error ||
      x.error === "Нет оценки запасов" ||
      x.error === "Недостаточно данных GTN";
    const cash = (x: Plan) =>
      x.launch +
      Object.entries(x.buy).reduce(
        (sum, [k, n]) => sum + n * d.market[k].price,
        0,
      );
    const titles: Record<number, string> = {
      3: "Мой план",
      1: c.stock ? "Купить недостающее" : "Купить всё",
      2: "Своими силами",
    };
    const money = (n: number) => (Number.isFinite(n) ? fmt(n) + " кр." : "—");
    return (
      <div className="plan">
        {j.itemId && (
          <>
            <div className="quote">
              <div>
                Купить все прямые ингредиенты на GTN
                <small>
                  Без учёта склада ·{" "}
                  {fmt(Math.ceil((a?.output || qty) / j.quantity))} изг.
                  {quote.missing > 0 && " · оценка при наличии всего объёма"}
                </small>
              </div>
              <div>
                <strong>{money(quote.full)}</strong>
                {!!quote.missing && (
                  <small className="bad">
                    Не хватает {fmt(quote.missing)} шт. · доступно на{" "}
                    {money(quote.partial)}
                  </small>
                )}
              </div>
            </div>
            <div className="compare">
              {variants.map(({ m, a: x }) => (
                <button
                  key={m}
                  aria-pressed={mode === m}
                  onClick={() => selectMode(m, choices)}
                >
                  <strong>{titles[m]}</strong>
                  {x && ready(x) ? (
                    <>
                      <span>Затраты {money(x.cost)}</span>
                      <span>{time(x.ms)}</span>
                      <b className={x.profit >= 0 ? "good" : "bad"}>
                        Прибыль {money(x.profit)}
                      </b>
                    </>
                  ) : (
                    <span className="bad">
                      {x?.error || "Недостаточно запасов"}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </>
        )}
        {!a ? (
          <p className="bad">
            Запасов недостаточно даже для одного изготовления.
          </p>
        ) : (
          <>
            {a.error && <p className="bad">{a.error}</p>}
            {ready(a) && (
              <>
                <div className="metrics">
                  <div>
                    Выпуск<b>{fmt(a.output)} шт.</b>
                  </div>
                  <div>
                    Продано за 7 дней<b>{fmt(d.market[id]?.sold7d)} шт.</b>
                  </div>
                  <div>
                    Время<b>{time(a.ms)}</b>
                  </div>
                  <div>
                    Прибыль партии
                    <b className={a.profit >= 0 ? "good" : "bad"}>
                      {money(a.profit)}
                    </b>
                  </div>
                </div>
                <div className="budget">
                  <div>
                    <span>Нужно кредитов</span>
                    <strong>{money(cash(a))}</strong>
                  </div>
                  <div>
                    Покупки на GTN <b>{money(cash(a) - a.launch)}</b>
                  </div>
                  <div>
                    Запуски миссий <b>{money(a.launch)}</b>
                  </div>
                  <div>
                    Доля затрат на нужные награды{" "}
                    <b>{money(a.cash - (cash(a) - a.launch))}</b>
                  </div>
                  <div>
                    Стоимость запасов <b>{money(a.value)}</b>
                  </div>
                  <div>
                    Затраты для расчёта прибыли <strong>{money(a.cost)}</strong>
                  </div>
                  <div>
                    Прибыль за штуку <b>{money(a.each)}</b>
                  </div>
                  <div>
                    Прибыль за час <b>{money(a.hour)}</b>
                  </div>
                </div>
              </>
            )}
            {j.itemId && (
              <>
                <div className="line">
                  <h3>Материалы</h3>
                  <div className="spacer" />
                  {Object.keys(choices).length > 0 && (
                    <button onClick={() => selectMode(3)}>
                      Сбросить выбор
                    </button>
                  )}
                </div>
                <p>
                  Выберите источник для каждого материала. «Авто» подбирает
                  самый дешёвый доступный вариант.
                </p>
                {Object.entries(a.need).map(([k, q]) => {
                  const bought = a.buy[k] || 0,
                    used = a.used[k] || 0,
                    work = q - used - bought;
                  const p = d.market[k];
                  return (
                    <div key={k} className="material">
                      <div>
                        {link(k)}
                        <small>
                          Нужно {fmt(q)} шт. · GTN {money(p?.price)} / шт.
                        </small>
                      </div>
                      <div className="allocation">
                        {!!used && (
                          <span>
                            Со склада <b>{fmt(used)}</b>
                          </span>
                        )}
                        {!!bought && (
                          <span>
                            Купить <b>{fmt(bought)}</b> за{" "}
                            {money(bought * p.price)}
                          </span>
                        )}
                        {work > 0 && (
                          <span>
                            {a.steps.some((x) => x.id === k)
                              ? a.steps.find((x) => x.id === k)?.job.itemId
                                ? "Изготовить"
                                : "Добыть"
                              : "Не хватает"}{" "}
                            <b>{fmt(work)}</b>
                          </span>
                        )}
                        {!!a.left[k] && <span>Останется {fmt(a.left[k])}</span>}
                      </div>
                      <select
                        aria-label={"Источник · " + (d.items[k]?.name || k)}
                        value={
                          mode === 1
                            ? "buy"
                            : mode === 2
                              ? "work"
                              : choices[k] || "auto"
                        }
                        onChange={(e) =>
                          selectMode(3, {
                            ...(mode === 3
                              ? choices
                              : Object.fromEntries(
                                  Object.keys(a.need).map((id) => [
                                    id,
                                    mode === 1 ? "buy" : "work",
                                  ]),
                                )),
                            [k]: e.target.value as Choices[string],
                          })
                        }
                      >
                        <option value="auto">Авто</option>
                        <option value="buy">Купить</option>
                        <option value="work">Добыть / создать</option>
                      </select>
                    </div>
                  );
                })}
              </>
            )}
            {ready(a) && (
              <>
                <h3>Порядок работ</h3>
                {[...a.steps].reverse().map(({ job, runs, id: k, cost }, i) => (
                  <div className="step" key={i}>
                    <b>{i + 1}</b>
                    <div>
                      {job.name}
                      <small>
                        {label(job.skill)} ·{" "}
                        {job.itemId ? "Изготовить" : "Отправить спутника"} ×{" "}
                        {fmt(runs)}
                        {!job.itemId && " · " + (d.items[k]?.name || k)}
                      </small>
                    </div>
                    <div>
                      {time(runs * job.timeMs)}
                      {!job.itemId && (
                        <small>
                          {money(job.cost * runs)} · доля {money(cost)}
                        </small>
                      )}
                    </div>
                  </div>
                ))}
                {j.itemId && (
                  <button className="primary" onClick={() => review(a)}>
                    Применить к складу
                  </button>
                )}
              </>
            )}
          </>
        )}
      </div>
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
      if (j.itemId && !available(j, h))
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
            defaultValue={qty}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (Number.isSafeInteger(n) && n > 0) set(n);
            }}
            onBlur={(e) => {
              e.target.value = String(qty);
            }}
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
              {!available(j, h) && variant(j)}
              <details>
                <summary>Состав и все способы получения</summary>
                {ingredients(j, Math.ceil(qty / j.quantity), [id])}
              </details>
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
              {!available(j, h) && variant(j)}
            </>
          )}
        </article>
      ))}
    </>
  );
}
