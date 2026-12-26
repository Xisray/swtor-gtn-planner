import { createRoot } from "react-dom/client";
import { useEffect, useMemo, useState } from "react";
import {
  calculator,
  groups,
  modes,
  columns,
  type SortField,
  defaults,
  type Base,
  type Hero,
  type Filters,
} from "./engine";
import { key, readDB, label, fmt, time, mergeData, type DB } from "./model";
import { fetchData, servers } from "./storage";
import { Editor, Icon, Select, Modal, skillIcon } from "./ui";
import { Card, ItemLink, type Draft } from "./card";
import { Transfer } from "./transfer";
import { PatchEditor } from "./patch";
import "./style.css";

function App() {
  const [db, update] = useState(readDB),
    [ix, pick] = useState(0),
    [raw, load] = useState<Base>(),
    [error, fail] = useState(""),
    [tick, reload] = useState(0),
    [busy, wait] = useState(true);
  const [panel, show] = useState(""),
    [visible, more] = useState(100),
    [query, search] = useState(""),
    [stack, nav] = useState<{ id: string; draft: Draft }[]>([]),
    [target, edit] = useState(""),
    [page, turn] = useState(0);
  const s = db.server,
    server = db.servers[s],
    heroes = server.heroes,
    h = heroes[ix],
    f = db.filter,
    fee = server.fee;
  function change(next: DB) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      update(next);
      turn(0);
    } catch {
      alert("Не удалось сохранить данные браузера");
    }
  }
  function profile(p: Partial<typeof server>) {
    change({ ...db, servers: { ...db.servers, [s]: { ...server, ...p } } });
  }
  function save(x: Hero) {
    profile({ heroes: heroes.map((y, i) => (i === ix ? x : y)) });
  }
  function filter(p: Partial<Filters>) {
    change({ ...db, filter: { ...f, ...p } });
  }
  function close() {
    if (target) edit("");
    else if (stack.length) nav(stack.slice(0, -1));
    else {
      show("");
      search("");
      more(100);
    }
  }
  function open(k: string) {
    if (stack.at(-1)?.id !== k)
      nav([...stack, { id: k, draft: { qty: 1, limits: [], plans: {} } }]);
  }
  const id = stack.at(-1)?.id;
  useEffect(() => {
    let active = true;
    wait(true);
    fail("");
    fetchData({ server: s })
      .then((x) => {
        if (active) load(x);
      })
      .catch((e) => {
        if (active) fail(String(e));
      })
      .finally(() => {
        if (active) wait(false);
      });
    return () => {
      active = false;
    };
  }, [s, tick]);
  const d = useMemo(() => raw && mergeData(raw, db.fixes), [raw, db.fixes]);
  const calc = useMemo(
    () => h && d && calculator(d, h, fee, f.stock),
    [h, d, fee, f.stock],
  );
  const rows = useMemo(() => calc?.rows(f) || [], [calc, f]);
  const sortFields = Object.keys(columns) as SortField[];
  const unused = sortFields.filter((k) => !f.sort.some((r) => r.field === k));
  function sortBy(field: SortField, add = false) {
    const index = f.sort.findIndex((r) => r.field === field);
    if (index >= 0)
      filter({
        sort: f.sort.map((r) =>
          r.field === field ? { field, desc: !r.desc } : r,
        ),
      });
    else filter({ sort: [...(add ? f.sort : []), { field, desc: true }] });
  }
  const provisional =
    fee === ""
      ? "Прибыль предварительная · комиссия не задана"
      : "Комиссия " + fee + "%";
  function editor(create: boolean) {
    return (
      <Editor
        hero={create ? undefined : h}
        save={(x) => {
          if (heroes.some((y, i) => y.name === x.name && (create || i !== ix)))
            return alert("Имя занято");
          if (create) {
            profile({ heroes: [...heroes, x] });
            pick(heroes.length);
          } else save(x);
          show("");
        }}
      />
    );
  }
  const matches = (a: { name: string; id: string }) =>
    (a.name + " " + a.id).toLowerCase().includes(query.toLowerCase());
  const ctx = d && calc && { d, h, calc, save, edit, open };
  const link = (k: string) => <ItemLink d={d!} open={open} id={k} />;
  const title = target
    ? "Общая база · редактор"
    : id
      ? d?.items[id]?.name || id
      : panel;
  const indicator = (k: string) => (db.fixes[k] ? " ✦" : "");
  const stock = (
    <label className="check">
      <input
        type="checkbox"
        checked={f.stock}
        onChange={() => filter({ stock: !f.stock })}
      />{" "}
      Использовать склад
    </label>
  );
  const timeStamp = d && new Date(d.asOf).toLocaleString("ru-RU");
  return (
    <div className="app SWTOR">
      <div className="bar">
        <div className="wrap line">
          <svg
            className="logo"
            viewBox="0 0 52 52"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="26" cy="26" r="20" strokeDasharray="27 4.416" />
            <path d="M26 1 36 26 26 51 16 26Z M1 26 26 17 51 26 26 35Z" />
            <circle cx="26" cy="26" r="4" fill="currentColor" />
          </svg>
          <div className="brand">
            GTN <b>PLANNER</b>
            <small>STAR WARS · THE OLD REPUBLIC</small>
          </div>
          <div className="spacer" />

          <button onClick={() => show("Данные JSON")}>⇅　JSON</button>
        </div>
      </div>
      <main className="wrap">
        <div className="line status">
          <label>
            Сервер GTN
            <Select
              value={s}
              options={servers}
              onChange={(server) => {
                pick(0);
                load(undefined);
                change({ ...db, server });
              }}
            />
          </label>
          {h && (
            <>
              <label>
                Персонаж
                <Select
                  options={heroes.map((y) => y.name)}
                  value={h.name}
                  onChange={(n) => {
                    pick(heroes.findIndex((y) => y.name === n));
                    turn(0);
                  }}
                />
              </label>
              <button
                className="star"
                disabled={ix === 0}
                title={
                  ix === 0
                    ? "Выбран первым при открытии сервера"
                    : "Этот персонаж будет выбираться при открытии сервера"
                }
                onClick={() => {
                  profile({ heroes: [h, ...heroes.filter((y) => y !== h)] });
                  pick(0);
                }}
              >
                {ix === 0 ? "★ Основной" : "☆ Сделать основным"}
              </button>
              <button
                aria-label="Добавить персонажа"
                title="Добавить персонажа"
                onClick={() => show("Новый персонаж")}
              >
                ＋
              </button>
              <button onClick={() => show("Персонаж")}>Настроить</button>
            </>
          )}
          <label>
            Комиссия, %
            <input
              type="number"
              min="0"
              max="100"
              step="any"
              placeholder="—"
              value={fee}
              onChange={(e) => {
                if (e.target.validity.valid) profile({ fee: e.target.value });
              }}
            />
          </label>
          <div className="spacer" />
          <div className="meta">
            {busy
              ? "Загрузка Jedipedia…"
              : d && (
                  <>
                    Патч {d.patch}
                    <br />
                    {d.offline ? "Сохранённая копия" : "GTN"} · {timeStamp}
                  </>
                )}
          </div>
          <button disabled={busy} onClick={() => reload(tick + 1)}>
            ↻　Обновить
          </button>
        </div>
        {error && <p className="bad">{error}</p>}
        {!h ? (
          <div className="welcome">
            <div className="orbit">
              <div className="planet" />
            </div>
            <article className="setup">
              <small>ПРОФИЛЬ　 /　 {s.toUpperCase()}</small>
              <h1>Новый персонаж</h1>
              <p>Выберите три профессии и укажите текущие уровни навыков.</p>
              {editor(true)}
            </article>
          </div>
        ) : (
          <>
            <div className="line heading">
              <h1>Прибыльность</h1>
              <div className="spacer" />
              {["Доступность", "Склад", "Пресеты", "Общая база"].map((x) => (
                <button disabled={!d} key={x} onClick={() => show(x)}>
                  {x}
                </button>
              ))}
            </div>
            <div className="line careers">
              {Object.entries(h.skills).map(([k, n]) => (
                <span key={k}>
                  <Icon item={{ icon: skillIcon(k) }} />
                  {label(k)} <b>{n}</b>
                </span>
              ))}
              <div className="spacer" />
              {provisional}
            </div>
            <article className="board">
              <div className="line tools">
                <label className="grow">
                  Предмет
                  <input
                    type="search"
                    placeholder="Название или ID"
                    value={f.query}
                    onChange={(e) => filter({ query: e.target.value })}
                  />
                </label>
                <label>
                  Профессия
                  <Select
                    options={["Все", ...Object.keys(groups)]}
                    value={f.group}
                    onChange={(group) => filter({ group })}
                  />
                </label>

                <label>
                  Продано от
                  <input
                    type="number"
                    min={0}
                    value={f.sold}
                    placeholder="0"
                    onChange={(e) => filter({ sold: e.target.value })}
                  />
                </label>
                <label>
                  Прибыль от
                  <input
                    type="number"
                    value={f.min}
                    placeholder="Любая"
                    onChange={(e) => filter({ min: e.target.value })}
                  />
                </label>
                {stock}
                <button onClick={() => filter(defaults)}>Сбросить</button>
              </div>
              <div className="sorting line">
                <small>СОРТИРОВКА</small>
                {f.sort.map(({ field, desc }, i) => (
                  <div className="sortChip" key={field}>
                    <button
                      title="Изменить направление"
                      onClick={() => sortBy(field)}
                    >
                      <b>{i + 1}</b> {columns[field]} {desc ? "↓" : "↑"}
                    </button>
                    {i > 0 && (
                      <button
                        aria-label={"Повысить приоритет " + columns[field]}
                        title="Повысить приоритет"
                        onClick={() => {
                          const sort = [...f.sort];
                          [sort[i - 1], sort[i]] = [sort[i], sort[i - 1]];
                          filter({ sort });
                        }}
                      >
                        ←
                      </button>
                    )}
                    {f.sort.length > 1 && (
                      <button
                        aria-label={"Убрать " + columns[field]}
                        onClick={() =>
                          filter({
                            sort: f.sort.filter((r) => r.field !== field),
                          })
                        }
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
                {!!unused.length && (
                  <select
                    aria-label="Добавить поле сортировки"
                    value=""
                    onChange={(e) => sortBy(e.target.value as SortField, true)}
                  >
                    <option value="" disabled>
                      ＋ Добавить поле
                    </option>
                    {unused.map((k) => (
                      <option key={k} value={k}>
                        {columns[k]}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Предмет · {rows.length}</th>
                      <th>Профессия</th>
                      <th>Грейд</th>
                      <th>GTN / шт.</th>
                      {sortFields.map((k) => {
                        const i = f.sort.findIndex((r) => r.field === k);
                        return (
                          <th key={k}>
                            <button
                              title="Нажмите для сортировки. Shift + клик добавит поле"
                              className={i >= 0 ? "sorted" : ""}
                              onClick={(e) => sortBy(k, e.shiftKey)}
                            >
                              {columns[k]}{" "}
                              {i >= 0
                                ? (f.sort[i].desc ? "↓" : "↑") +
                                  (f.sort.length > 1 ? String(i + 1) : "")
                                : "↕"}
                            </button>
                          </th>
                        );
                      })}
                      <th>Получение</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows
                      .slice(page * 60, page * 60 + 60)
                      .map(({ a, options }) => {
                        const k = a.id,
                          p = d!.market[k];
                        return (
                          <tr
                            key={k}
                            onClick={() => open(k)}
                            title={
                              "Выручка " +
                              fmt(calc!.sale(k)) +
                              " / шт. · Затраты " +
                              fmt(a.cost / a.output) +
                              " / шт. · " +
                              time(a.ms / a.output) +
                              " / шт.\n" +
                              options
                                .map(
                                  (x) =>
                                    x.j.name +
                                    " · " +
                                    modes[x.mode] +
                                    " · " +
                                    (x.error || fmt(x.each)),
                                )
                                .join("\n")
                            }
                          >
                            <td>
                              <button className="item">
                                <Icon item={d!.items[k]} />
                                {d!.items[k]?.name || k}
                                {indicator("item:" + k)}
                              </button>
                            </td>
                            <td>{label(a.j.skill)}</td>
                            <td>{a.j.grade ?? "—"}</td>
                            <td>{fmt(p?.price)}</td>
                            <td>{fmt(p?.sold7d)}</td>
                            {a.error ? (
                              <td colSpan={2} className="reason">
                                {a.error}
                              </td>
                            ) : (
                              <>
                                <td className={a.each >= 0 ? "good" : "bad"}>
                                  {fmt(a.each)}
                                </td>
                                <td className={a.hour >= 0 ? "good" : "bad"}>
                                  {fmt(a.hour)}
                                </td>
                              </>
                            )}
                            <td>{modes[a.mode]}</td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
              {!rows.length && (
                <p>
                  {busy
                    ? "Получаем цены и рецепты…"
                    : "Нет подходящих предметов. Проверьте фильтры и навыки."}
                </p>
              )}
              {rows.length > 60 && (
                <div className="line pages">
                  <button disabled={!page} onClick={() => turn(page - 1)}>
                    ←
                  </button>
                  {page + 1} / {Math.ceil(rows.length / 60)}
                  <button
                    disabled={(page + 1) * 60 >= rows.length}
                    onClick={() => turn(page + 1)}
                  >
                    →
                  </button>
                </div>
              )}
            </article>
          </>
        )}
        <footer>
          Данные и изображения ·{" "}
          <a href="https://swtor.jedipedia.net/en/crew-skills">Jedipedia</a>　
          /　 Покупка оценивается по минимальной цене GTN.
        </footer>
      </main>
      {title && (
        <Modal title={title} close={close}>
          {target && raw && d ? (
            <PatchEditor
              target={target}
              d={d}
              base={raw}
              fixes={db.fixes}
              save={(fixes) => {
                change({ ...db, fixes });
                close();
              }}
            />
          ) : id && ctx ? (
            <Card
              key={id}
              draft={stack.at(-1)!.draft}
              updateDraft={(data) =>
                nav((prev) =>
                  prev.map((entry, i) =>
                    i === prev.length - 1
                      ? { ...entry, draft: { ...entry.draft, ...data } }
                      : entry,
                  ),
                )
              }
              {...ctx}
              id={id}
              stock={f.stock}
              toggle={() => {
                nav((prev) =>
                  prev.map((x) => ({
                    ...x,
                    draft: { ...x.draft, limits: [] },
                  })),
                );
                filter({ stock: !f.stock });
              }}
              fee={fee}
            />
          ) : (
            <>
              {panel === "Данные JSON" && (
                <Transfer
                  db={db}
                  h={h}
                  base={raw}
                  apply={(b, owner) => {
                    if (b.server !== s) load(undefined);
                    pick(
                      Math.max(
                        0,
                        b.servers[b.server].heroes.findIndex(
                          (x) => x.name === owner,
                        ),
                      ),
                    );
                    change(b);
                    close();
                  }}
                />
              )}
              {panel === "Новый персонаж" && editor(true)}
              {panel === "Персонаж" && (
                <>
                  {editor(false)}
                  <div className="dangerZone">
                    <button
                      className="danger"
                      onClick={() => show("Удаление персонажа")}
                    >
                      Удалить персонажа
                    </button>
                  </div>
                </>
              )}
              {panel === "Удаление персонажа" && (
                <>
                  <h3>
                    {h.name} · {s}
                  </h3>
                  <p>
                    Склад, пресеты и отметки доступности этого персонажа будут
                    удалены. Остальные персонажи и общая база сохранятся.
                  </p>
                  <div className="line">
                    <button onClick={() => show("Персонаж")}>Отмена</button>
                    <button
                      className="danger"
                      onClick={() => {
                        profile({ heroes: heroes.filter((_, i) => i !== ix) });
                        pick(0);
                        close();
                      }}
                    >
                      Удалить навсегда
                    </button>
                  </div>
                </>
              )}
              {panel === "Пресеты" && (
                <>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const n = String(
                        new FormData(e.currentTarget).get("name"),
                      ).trim();
                      if (n) save({ ...h, presets: { ...h.presets, [n]: f } });
                    }}
                  >
                    <input required name="name" placeholder="Название" />
                    <button>Сохранить текущие настройки</button>
                  </form>
                  {Object.entries(h.presets).map(([k, v]) => (
                    <p key={k}>
                      <button
                        onClick={() => {
                          filter(v);
                          close();
                        }}
                      >
                        {k}
                      </button>{" "}
                      <button
                        onClick={() => {
                          const presets = { ...h.presets };
                          delete presets[k];
                          save({ ...h, presets });
                        }}
                      >
                        Удалить
                      </button>
                    </p>
                  ))}
                </>
              )}
              {["Доступность", "Склад", "Общая база"].includes(panel) && (
                <input
                  type="search"
                  placeholder="Название или ID"
                  value={query}
                  onChange={(e) => {
                    search(e.target.value);
                    more(100);
                  }}
                />
              )}
              {d && panel === "Склад" && (
                <>
                  {stock}
                  {Object.values(d.items)
                    .filter((x) => (query ? matches(x) : h.stock[x.id] > 0))
                    .slice(0, visible)
                    .map((x) => (
                      <p className="line" key={x.id}>
                        {link(x.id)}
                        <input
                          type="number"
                          min={0}
                          value={h.stock[x.id] || 0}
                          onChange={(e) =>
                            save({
                              ...h,
                              stock: {
                                ...h.stock,
                                [x.id]: Math.max(
                                  0,
                                  Math.floor(+e.target.value),
                                ),
                              },
                            })
                          }
                        />
                      </p>
                    ))}
                  {!query && (
                    <p>Для добавления предмета введите его название или ID.</p>
                  )}
                </>
              )}
              {d &&
                panel === "Доступность" &&
                Object.values(d.jobs)
                  .filter((j) => j.locked && j.skill in h.skills && matches(j))
                  .map((j) => (
                    <p key={j.id}>
                      <label>
                        <input
                          type="checkbox"
                          checked={h.known.includes(j.id)}
                          onChange={(e) =>
                            save({
                              ...h,
                              known: e.target.checked
                                ? [...h.known, j.id]
                                : h.known.filter((k) => k !== j.id),
                            })
                          }
                        />
                        {j.itemId && <Icon item={d.items[j.itemId]} />} {j.name}{" "}
                        · {label(j.skill)} {j.skillLevel}
                      </label>
                    </p>
                  ))}
              {d && panel === "Общая база" && (
                <>
                  <p>
                    <button onClick={() => edit("item:new")}>+ Предмет</button>{" "}
                    <button onClick={() => edit("job:new")}>+ Миссия</button>
                  </p>
                  <p>Рецепт добавляется из карточки готового предмета.</p>
                  {Object.keys(db.fixes).map((k) => (
                    <button key={k} onClick={() => edit(k)}>
                      ✦ {k}
                    </button>
                  ))}
                  <h3>Неполные данные</h3>
                  {Object.values(d.jobs)
                    .filter(
                      (j) =>
                        matches(j) &&
                        !(j.itemId ? j.materials : j.normal).length,
                    )
                    .slice(0, visible)
                    .map((j) => (
                      <p key={j.id}>
                        <button onClick={() => edit("job:" + j.id)}>
                          {j.name} · {j.itemId ? "нет состава" : "нет наград"}
                        </button>
                      </p>
                    ))}
                  {Object.values(d.items)
                    .filter((x) => matches(x) && !d.market[x.id]?.price)
                    .slice(0, visible)
                    .map((x) => (
                      <p key={x.id}>
                        {link(x.id)} · нет цены{" "}
                        <button onClick={() => edit("item:" + x.id)}>
                          Правка
                        </button>
                      </p>
                    ))}
                </>
              )}
              {d &&
                ((panel === "Склад" &&
                  Object.values(d.items).filter((x) =>
                    query ? matches(x) : h.stock[x.id] > 0,
                  ).length > visible) ||
                  (panel === "Общая база" &&
                    (Object.values(d.jobs).filter(
                      (j) =>
                        matches(j) &&
                        !(j.itemId ? j.materials : j.normal).length,
                    ).length > visible ||
                      Object.values(d.items).filter(
                        (x) => matches(x) && !d.market[x.id]?.price,
                      ).length > visible))) && (
                  <button onClick={() => more(visible + 100)}>
                    Показать ещё
                  </button>
                )}
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("./offline.js");
