import { useState } from "react";
import {
  available,
  expected,
  type Base,
  type Job,
  type Selection,
  category,
  type Grade,
  type calculator,
} from "./engine";
import { fmt, label, time } from "./model";
import { Icon } from "./ui";

type Context = {
  d: Base;
  h: Selection;
  calc: ReturnType<typeof calculator>;
  edit: (k: string) => void;
  open: (id: string) => void;
};
export function GradeLabel({ grade }: { grade?: Grade }) {
  return (
    <span className="grade" aria-label={grade?.source || "Грейд не указан"}>
      {grade ? (grade.estimated ? "≈" : "") + grade.value : "—"}
    </span>
  );
}
export function ItemLink({
  d,
  open,
  id,
}: Pick<Context, "d" | "open"> & { id: string }) {
  return (
    <button className="item" onClick={() => open(id)}>
      <Icon item={d.items[id]} />
      {d.items[id]?.name || id}
    </button>
  );
}
const money = (n: number) => (Number.isFinite(n) ? fmt(n) + " кр." : "—");
function Ingredient({
  c,
  id,
  qty,
  path,
}: {
  c: Context;
  id: string;
  qty: number;
  path: string[];
}) {
  const [expanded, set] = useState(false);
  const { d, calc } = c,
    p = d.market[id],
    list = path.includes(id) ? [] : calc.routes(id, qty);
  const first = list[0],
    job = first?.job;
  const short = (p?.quantity || 0) < qty;
  return (
    <>
      <div className="matRow">
        <div className="matName">
          {list.length ? (
            <button
              className="expand"
              aria-label={"Источники " + (d.items[id]?.name || id)}
              aria-expanded={expanded}
              onClick={() => set(!expanded)}
            >
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M5 2l6 6-6 6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                />
              </svg>
            </button>
          ) : (
            <span />
          )}
          <div>
            <ItemLink {...c} id={id} />
            <small>
              {category(d.items[id]) ||
                (job?.itemId ? "Crafted Component" : "")}
            </small>
            {!job && <small>Нет данных о миссиях</small>}
            {job && !job.itemId && (
              <small className="origin">
                {first.estimated ? "Возможно · " : ""}
                {job.name}
                {list.length > 1 ? " +" + (list.length - 1) : ""}
              </small>
            )}
          </div>
        </div>
        <span data-label="Грейд">
          <GradeLabel grade={calc.grades[id]} />
        </span>
        <b data-label="Нужно">{fmt(qty)}</b>
        <span data-label="GTN / шт.">{fmt(p?.price)}</span>
        <span data-label="GTN всего">
          {fmt(p?.price * qty)}
          {short && (
            <small className="bad">
              {p?.price
                ? "Есть " + fmt(p.quantity) + " за " + fmt(p.price * p.quantity)
                : "Нет на GTN"}
            </small>
          )}
        </span>
        <span data-label="Время">
          {first ? (
            <>
              {first.partial && job.itemId ? "≈ " : ""}
              {time(first.ms)}
              <small>
                {job.itemId
                  ? first.partial
                    ? "Оценка"
                    : "С составом"
                  : first.estimated
                    ? "За запуск"
                    : fmt(first.runs) + " зап."}
              </small>
            </>
          ) : (
            "—"
          )}
        </span>
        <span data-label="Затраты">
          {first ? (
            <>
              {first.partial && job.itemId ? "≈ " : ""}
              {fmt(first.cost)}
              <small>
                {job.itemId
                  ? "Добыча"
                  : first.estimated
                    ? "За запуск"
                    : "Все запуски"}
              </small>
            </>
          ) : (
            "—"
          )}
        </span>
      </div>
      {expanded && (
        <div className="nested">
          {list.map(({ job }) => (
            <Source key={job.id} {...{ c, id, job, qty, path }} />
          ))}
        </div>
      )}
    </>
  );
}
function Source({
  c,
  id,
  job: j,
  qty,
  path,
}: {
  c: Context;
  id: string;
  job: Job;
  qty: number;
  path: string[];
}) {
  const { calc, h, edit, d } = c;
  const reason = available(j, h);
  const result =
    reason || path.length || (!j.itemId && !j.normal.some((r) => r.id === id))
      ? undefined
      : calc.calculate(j, id, qty);
  const runs = Math.ceil(qty / j.quantity);
  const quote = j.itemId ? calc.quote(j, qty) : null;
  const m = j.itemId ? null : calc.mission(j, id);
  const launches = m?.yieldN ? Math.ceil(qty / m.yieldN) : 0;
  const route = j.itemId
    ? calc.routes(id, qty).find((r) => r.job.id === j.id)
    : undefined;
  if (m && !launches)
    return (
      <div className="possible">
        <div>
          <strong>{j.name}</strong>
          <small>
            {label(j.skill)} · Навык {j.skillLevel} {reason && "· " + reason}
          </small>
        </div>
        <div>
          {j.rewardText}
          <small>Возможная награда · выход неизвестен</small>
        </div>
        <div>
          {time(j.timeMs)} · {money(j.cost)}
          <small>За запуск</small>
        </div>
        <button onClick={() => edit("job:" + j.id)}>Награды</button>
      </div>
    );
  return (
    <section className="source">
      <div className="line">
        <strong>{j.itemId ? label(j.skill) : j.name}</strong>
        {!j.itemId && (
          <span>
            {label(j.skill)} · Грейд {j.grade ?? "—"}
          </span>
        )}
        <span>Навык {j.skillLevel}</span>
        {reason && <span className="bad">{reason}</span>}
        <div className="spacer" />
        <button onClick={() => edit("job:" + j.id)}>
          {j.itemId ? "Изменить рецепт" : "Изменить миссию"}
        </button>
      </div>
      {quote && (
        <>
          <div className="summaryLine">
            <span>
              Крафт <b>{time(j.timeMs * runs)}</b>
            </span>
            <span>
              Выпуск <b>{fmt(runs * j.quantity)} шт.</b>
            </span>
            <span>
              Все ингредиенты на GTN <b>{money(quote.full)}</b>
            </span>
          </div>
          {route && (
            <div className="chain">
              <div>
                Подготовка материалов{" "}
                <b>
                  {time(route.childrenMs)} · {money(route.childrenCost)}
                </b>
              </div>
              <div>
                Вместе с крафтом{" "}
                <b>
                  {time(route.ms)} · {money(route.cost)}
                </b>
              </div>
              {route.restricted && (
                <small>
                  Справочно. В сумму входят работы вне выбранных навыков или без
                  отметки доступности.
                </small>
              )}
              {route.partial && (
                <small>
                  Неполная оценка. Для неизвестного выхода взят один запуск на
                  материал.
                  {!!route.missing &&
                    " Пропущено позиций без данных о работе — " +
                      route.missing +
                      "."}{" "}
                  В прибыль эти оценки не входят.
                </small>
              )}
            </div>
          )}
          {!!quote.missing && (
            <p className="bad">
              Не хватает {fmt(quote.missing)} шт. На GTN доступно на{" "}
              {money(quote.partial)}.
            </p>
          )}
          {j.materials.length ? (
            <div className="materials">
              <div className="matRow headings">
                <span>Ингредиент</span>
                <span>Грейд</span>
                <span>Нужно</span>
                <span>GTN / шт.</span>
                <span>GTN всего</span>
                <span>Время</span>
                <span>Затраты</span>
              </div>
              {j.materials.map((a, i) => (
                <Ingredient
                  key={i + ":" + a.id}
                  c={c}
                  id={a.id}
                  qty={runs * a.quantity}
                  path={[...path, id]}
                />
              ))}
            </div>
          ) : (
            <p>Состав не указан</p>
          )}
        </>
      )}
      {m && (
        <>
          <div className="summaryLine">
            <span>
              Запусков <b>{fmt(launches)}</b>
            </span>
            <span>
              Добыча <b>{time(j.timeMs * launches)}</b>
            </span>
            <span>
              Стоимость <b>{money(j.cost * launches)}</b>
            </span>
            <span>
              Ожидается <b>{fmt(m.yieldN * launches)} шт.</b>
            </span>
          </div>
          <details>
            <summary>
              Награды за запуск · {money(j.cost)} · {time(j.timeMs)}
            </summary>
            {j.normal.map((r, i) => {
              const a = calc.mission(j, r.id);
              return (
                <p key={i}>
                  <ItemLink {...c} id={r.id} /> {r.amount} шт. · {r.percent} · В
                  среднем {fmt(expected(r))} · Доля затрат {money(a.share)} ·
                  Прибыль {money(a.yieldN * calc.sale(r.id) - a.share)}
                </p>
              );
            })}
            <p>Прибыль миссии {money(m.total - j.cost)}</p>
          </details>
        </>
      )}
      {result &&
        !path.length &&
        (result.error ? (
          <p className="bad">{result.error}</p>
        ) : (
          <div className="summaryLine result">
            <span>
              {j.itemId ? "Мин. затраты с GTN" : "Доля затрат"}{" "}
              <b>{money(result.cost)}</b>
            </span>
            <span>
              Время для прибыли <b>{time(result.ms)}</b>
            </span>
            <span>
              Прибыль партии{" "}
              <b className={result.profit >= 0 ? "good" : "bad"}>
                {money(result.profit)}
              </b>
            </span>
          </div>
        ))}
    </section>
  );
}
export function Card(
  c: Context & {
    id: string;
    qty: number;
    setQty: (n: number) => void;
    fee: string;
  },
) {
  const { d, calc, id, qty, setQty, edit } = c,
    item = d.items[id],
    p = d.market[id],
    list = calc.routes(id, qty).map((x) => x.job);
  return (
    <>
      <div className="line itemTop">
        <Icon item={item} />
        {category(item) && <strong>{category(item)}</strong>}
        <span>
          Грейд <GradeLabel grade={calc.grades[id]} />
        </span>
        <span>
          Цена GTN <strong>{money(p?.price)}</strong>
        </span>
        <span>
          Продано за 7 дней <b>{fmt(p?.sold7d)}</b>
        </span>
        <div className="spacer" />
        <button onClick={() => edit("item:" + id)}>Изменить предмет</button>
      </div>
      <div className="line itemTop">
        <label>
          Количество{" "}
          <input
            type="number"
            min={1}
            defaultValue={qty}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (Number.isSafeInteger(n) && n > 0) setQty(n);
            }}
            onBlur={(e) => (e.target.value = String(qty))}
          />
        </label>
        {qty > 1 && (
          <span>
            Всего на GTN <b>{money(p?.price * qty)}</b>
          </span>
        )}
        <span>
          {Number.isFinite(calc.sale(id))
            ? "Выручка за шт. " +
              money(calc.sale(id)) +
              (c.fee === "" ? " до комиссии" : " после комиссии")
            : "Недостаточно данных о продаже"}
        </span>
        <div className="spacer" />
        <button onClick={() => edit("job:new:" + id)}>＋ Рецепт</button>
      </div>
      {list.map((j) => (
        <Source key={j.id} c={c} job={j} id={id} qty={qty} path={[]} />
      ))}
      {!list.length && <p>Нет сведений о крафте или миссиях.</p>}
      {list.some((j) => j.itemId) && (
        <p className="hint">
          Цены в кредитах. Если выход неизвестен, указаны время и цена одного
          запуска. Раскройте строку для просмотра состава или миссий. Прибыль
          учитывает самые дешёвые доступные способы получения.
        </p>
      )}
    </>
  );
}
