import { useState } from "react";
import { equal, checkRecord, label, type Patch } from "./model";
import { groups, type Base, type Grade } from "./engine";
import { Icon, Select } from "./ui";

const names: Record<string, string> = {
  name: "Название",
  grade: "Грейд",
  skill: "Профессия",
  skillLevel: "Навык",
  timeMs: "Время",
  locked: "Требует открытия",
  quantity: "Выход",
  itemId: "Результат",
  materials: "Ингредиенты",
  cost: "Стоимость",
  normal: "Награды",
};
function ItemPicker({
  d,
  id,
  pick,
}: {
  d: Base;
  id: string;
  pick: (id: string) => void;
}) {
  const [query, search] = useState<string | null>(null);
  const results = query
    ? Object.values(d.items)
        .filter((x) =>
          (x.name + " " + x.id).toLowerCase().includes(query.toLowerCase()),
        )
        .slice(0, 8)
    : [];
  return (
    <div className="picker">
      {query === null && id ? (
        <div className="line">
          <Icon item={d.items[id]} />
          <button type="button" onClick={() => search("")}>
            {d.items[id]?.name || id} ▾
          </button>
        </div>
      ) : (
        <>
          <input
            aria-label="Найти предмет"
            placeholder="Название или ID"
            type="search"
            value={query || ""}
            onChange={(e) => search(e.target.value)}
          />
          {results.map((x) => (
            <button
              type="button"
              key={x.id}
              className="item"
              onClick={() => {
                pick(x.id);
                search(null);
              }}
            >
              <Icon item={x} />
              {x.name} <small>{x.id}</small>
            </button>
          ))}
          {query && !results.length && (
            <p>Нет совпадений. Добавьте предмет в общей базе.</p>
          )}
          {id && (
            <button type="button" onClick={() => search(null)}>
              Отмена
            </button>
          )}
        </>
      )}
    </div>
  );
}
export function PatchEditor({
  target,
  base,
  d,
  fixes,
  save,
  grades,
}: {
  target: string;
  base: Base;
  d: Base;
  fixes: Record<string, Patch>;
  save: (fixes: Record<string, Patch>) => void;
  grades: Record<string, Grade>;
}) {
  const [type, id, output] = target.split(":"),
    add = id === "new",
    item = type === "item";
  const original: any = (item ? base.items : base.jobs)[id] || {};
  const prev = fixes[target];
  const current: any =
    (item ? d.items : d.jobs)[id] ??
    (item
      ? { id: add ? "" : id, name: "" }
      : {
          id: add ? "" : id,
          name: "",
          skill: output ? "artifice" : "archaeology",
          skillLevel: 1,
          timeMs: 60000,
          locked: false,
          ...(output
            ? {
                itemId: output === "choose" ? "" : output,
                quantity: 1,
                materials: [],
              }
            : { cost: 0, normal: [], grade: 1 }),
        });
  const [obj, set] = useState<Record<string, any>>(current);
  const [error, fail] = useState("");
  const craft = !!output || !!current.itemId;
  const fields = item
    ? ["name", "grade"]
    : [
        "name",
        "skill",
        "skillLevel",
        "timeMs",
        "locked",
        ...(craft
          ? ["itemId", "quantity", "materials", "grade"]
          : ["cost", "grade", "normal"]),
      ];
  const update = (k: string, v: any) => set({ ...obj, [k]: v });
  const list = craft ? "materials" : "normal";
  const rows: any[] = obj[list] || [];
  function replace(i: number, values: Record<string, any>) {
    update(
      list,
      rows.map((r, n) => (n === i ? { ...r, ...values } : r)),
    );
  }
  function commit() {
    try {
      if (!add && id !== obj.id) throw Error("Нельзя менять ID");
      if (add && (item ? d.items : d.jobs)[obj.id])
        throw Error("Этот ID уже занят");
      if (craft && !obj.itemId) throw Error("Выберите готовый предмет");
      if (craft && rows.some((r) => r.id === obj.itemId))
        throw Error("Предмет не может входить в собственный состав");
      if (
        !item &&
        !craft &&
        rows.some((r) => {
          const [a, b = a] = r.amount.split(/[-–—]/).map(Number);
          return !Number.isInteger(a) || !Number.isInteger(b) || b < a;
        })
      )
        throw Error("Проверьте диапазон награды");
      const changes: Record<string, any> = {},
        old: Record<string, any> = {};
      for (const k of fields) {
        if (obj[k] !== undefined && !equal(obj[k], original[k])) {
          changes[k] = obj[k];
          old[k] = prev && k in prev.old ? prev.old[k] : (original[k] ?? null);
        }
      }
      checkRecord({ ...original, ...changes, id: obj.id }, type);
      const next = { ...fixes },
        key = type + ":" + obj.id;
      if (Object.keys(changes).length)
        next[key] = { fields: changes, old, patch: prev?.patch || base.patch };
      else delete next[key];
      save(next);
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e));
    }
  }
  function number(k: string, title: string, min = 0) {
    return (
      <label>
        {title}
        <input
          type="number"
          required
          min={min}
          value={obj[k] ?? ""}
          onChange={(e) =>
            update(k, e.target.value === "" ? "" : +e.target.value)
          }
        />
      </label>
    );
  }
  function describe(k: string, v: any): string {
    if (v == null) return "нет значения";
    if (Array.isArray(v))
      return (
        v
          .map(
            (r) =>
              (d.items[r.id]?.name || r.id) +
              " · " +
              (r.quantity ?? r.amount + " / " + r.percent),
          )
          .join(", ") || "пусто"
      );
    if (k === "timeMs") return v / 1000 + " с";
    if (k === "locked") return v ? "да" : "нет";
    return String(v);
  }
  return (
    <form
      className="record"
      onSubmit={(e) => {
        e.preventDefault();
        commit();
      }}
    >
      <div className="line">
        {item && <Icon item={d.items[id]} />}
        <strong>{item ? "Предмет" : craft ? "Рецепт" : "Миссия"}</strong>
        {!add && <span>ID {id}</span>}
        <div className="spacer" />
        <small>Патч {base.patch}</small>
      </div>
      <div className="line">
        {add && (
          <label>
            ID
            <input
              required
              pattern="[0-9]+"
              inputMode="numeric"
              value={obj.id}
              onChange={(e) => update("id", e.target.value.trim())}
            />
          </label>
        )}
        <label className="grow">
          Название
          <input
            required
            value={obj.name}
            onChange={(e) => update("name", e.target.value)}
          />
        </label>
        {(!craft || item) && (
          <label>
            Грейд
            <input
              type="number"
              min={1}
              placeholder={
                item && grades[id]
                  ? (grades[id].estimated ? "≈ " : "") + grades[id].value
                  : "—"
              }
              value={obj.grade ?? ""}
              onChange={(e) =>
                update("grade", e.target.value ? +e.target.value : undefined)
              }
            />
          </label>
        )}
      </div>
      {item && (
        <p className="hint">
          Грейд применяется во всех рецептах и на всех серверах. Оставьте поле
          пустым для автоматического определения.
        </p>
      )}
      {!item && (
        <>
          <div className="line">
            <label className="grow">
              Профессия
              <Select
                value={obj.skill}
                options={
                  craft
                    ? groups.Crafting
                    : [...groups.Gathering, ...groups.Missions]
                }
                names={(craft
                  ? groups.Crafting
                  : [...groups.Gathering, ...groups.Missions]
                ).map(label)}
                onChange={(v) => update("skill", v)}
              />
            </label>
            {number("skillLevel", "Навык")}
            <label>
              Время, сек.
              <input
                required
                type="number"
                min="0.001"
                step="0.001"
                value={obj.timeMs === "" ? "" : obj.timeMs / 1000}
                onChange={(e) =>
                  update(
                    "timeMs",
                    e.target.value === ""
                      ? ""
                      : Math.round(+e.target.value * 1000),
                  )
                }
              />
            </label>
            {craft
              ? number("quantity", "Выход, шт.", 1)
              : number("cost", "Цена, кр.")}
          </div>
          <label>
            <input
              type="checkbox"
              checked={!!obj.locked}
              onChange={(e) => update("locked", e.target.checked)}
            />{" "}
            Требует отдельного изучения или открытия
          </label>
          {craft && (
            <div className="line">
              Готовый предмет{" "}
              <ItemPicker
                d={d}
                id={obj.itemId}
                pick={(v) => update("itemId", v)}
              />
            </div>
          )}
          <div className="line">
            <strong>{names[list]}</strong>
            <div className="spacer" />
            <button
              type="button"
              onClick={() =>
                update(list, [
                  ...rows,
                  craft
                    ? { id: "", quantity: 1 }
                    : { id: "", amount: "1", percent: "100%" },
                ])
              }
            >
              ＋ {craft ? "Ингредиент" : "Награда"}
            </button>
          </div>
          {rows.map((r, i) => {
            const [lo, hi = lo] = String(r.amount ?? "").split(/[-–—]/);
            return (
              <div className="line editRow" key={i + ":" + r.id}>
                <ItemPicker
                  d={d}
                  id={r.id}
                  pick={(v) => replace(i, { id: v })}
                />
                {craft ? (
                  <label>
                    Количество
                    <input
                      required
                      type="number"
                      min="1"
                      value={r.quantity}
                      onChange={(e) =>
                        replace(i, {
                          quantity:
                            e.target.value === "" ? "" : +e.target.value,
                        })
                      }
                    />
                  </label>
                ) : (
                  <>
                    <label>
                      От
                      <input
                        required
                        type="number"
                        min="0"
                        value={lo}
                        onChange={(e) =>
                          replace(i, { amount: e.target.value + "–" + hi })
                        }
                      />
                    </label>
                    <label>
                      До
                      <input
                        required
                        type="number"
                        min={lo || 0}
                        value={hi}
                        onChange={(e) =>
                          replace(i, { amount: lo + "–" + e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Шанс, %
                      <input
                        required
                        type="number"
                        min="0"
                        max="100"
                        step="any"
                        value={r.percent.replace("%", "").replace(",", ".")}
                        onChange={(e) =>
                          replace(i, { percent: e.target.value + "%" })
                        }
                      />
                    </label>
                  </>
                )}
                <button
                  type="button"
                  aria-label="Удалить строку"
                  onClick={() =>
                    update(
                      list,
                      rows.filter((_, n) => n !== i),
                    )
                  }
                >
                  ×
                </button>
              </div>
            );
          })}
        </>
      )}
      {prev &&
        Object.keys(prev.fields).map((k) => (
          <div key={k} className="correction">
            <span>
              ✦ {names[k]} · {describe(k, prev.fields[k])}
            </span>
            {!equal(prev.old[k], original[k] ?? null) && (
              <p>
                Было в {prev.patch} — {describe(k, prev.old[k])}. Сейчас —{" "}
                {describe(k, original[k])}.
              </p>
            )}
            {original.id && (
              <button type="button" onClick={() => update(k, original[k])}>
                Вернуть исходное
              </button>
            )}
          </div>
        ))}
      {error && (
        <p className="bad" role="alert">
          {error}
        </p>
      )}
      <div className="line">
        <button className="primary">Сохранить</button>
        {prev && (
          <button
            type="button"
            onClick={() => {
              const next = { ...fixes };
              delete next[target];
              save(next);
            }}
          >
            {original.id ? "Сбросить поправки" : "Удалить запись"}
          </button>
        )}
      </div>
    </form>
  );
}
