import { createRoot } from "react-dom/client";
import { useEffect, useMemo, useState } from "react";
import {
  calculator,
  groups,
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
import { Card, ItemLink, GradeLabel } from "./card";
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
    [category, chooseCategory] = useState("Предметы"),
    [visible, more] = useState(100),
    [query, search] = useState(""),
    [stack, nav] = useState<{ id: string; qty: number }[]>([]),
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
    if (stack.at(-1)?.id !== k) nav([...stack, { id: k, qty: 1 }]);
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
  const calc = useMemo(() => h && d && calculator(d, h, fee), [h, d, fee]);
  const rows = useMemo(() => calc?.rows(f) || [], [calc, f]);
  const sortFields = Object.keys(columns) as SortField[];
  function sortBy(field: SortField) {
    filter({ sort: { field, desc: f.sort.field !== field || !f.sort.desc } });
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
  const ctx = d && calc && { d, h, calc, edit, open };
  const link = (k: string) => <ItemLink d={d!} open={open} id={k} />;
  const records =
    !d || panel !== "Общая база"
      ? []
      : [
          ...(category === "Предметы" ||
          category === "Без грейда" ||
          category === "Неполные данные" ||
          category === "Поправки"
            ? Object.values(d.items)
                .filter(
                  (x) =>
                    matches(x) &&
                    (category === "Предметы" ||
                      (category === "Без грейда" && !calc?.grades[x.id]) ||
                      (category === "Неполные данные" &&
                        !d.market[x.id]?.price) ||
                      (category === "Поправки" && db.fixes["item:" + x.id])),
                )
                .map((x) => ({
                  key: "item:" + x.id,
                  name: x.name,
                  id: x.id,
                  reason: category === "Неполные данные" ? "Нет цены" : "",
                }))
            : []),
          ...(["Рецепты", "Миссии", "Неполные данные", "Поправки"].includes(
            category,
          )
            ? Object.values(d.jobs)
                .filter(
                  (j) =>
                    matches(j) &&
                    ((category === "Рецепты" && j.itemId) ||
                      (category === "Миссии" && !j.itemId) ||
                      (category === "Неполные данные" &&
                        !(j.itemId ? j.materials : j.normal).length) ||
                      (category === "Поправки" && db.fixes["job:" + j.id])),
                )
                .map((j) => ({
                  key: "job:" + j.id,
                  name: j.name,
                  id: j.itemId,
                  reason:
                    category === "Неполные данные"
                      ? j.itemId
                        ? "Нет состава"
                        : "Нет наград"
                      : label(j.skill),
                }))
            : []),
        ];
  const title = target
    ? "Общая база · редактор"
    : id
      ? d?.items[id]?.name || id
      : panel;
  const indicator = (k: string) => (db.fixes[k] ? " ✦" : "");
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
              {["Доступность", "Пресеты", "Общая база"].map((x) => (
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

                <button onClick={() => filter(defaults)}>Сбросить</button>
              </div>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Предмет · {rows.length}</th>
                      <th>Профессия</th>
                      <th>Грейд</th>
                      <th>GTN / шт.</th>
                      {sortFields.map((k) => (
                        <th
                          key={k}
                          aria-sort={
                            f.sort.field === k
                              ? f.sort.desc
                                ? "descending"
                                : "ascending"
                              : "none"
                          }
                        >
                          <button
                            className={f.sort.field === k ? "sorted" : ""}
                            onClick={() => sortBy(k)}
                          >
                            {columns[k]}{" "}
                            {f.sort.field === k
                              ? f.sort.desc
                                ? "↓"
                                : "↑"
                              : "↕"}
                          </button>
                        </th>
                      ))}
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
                                    x.j.name + " · " + (x.error || fmt(x.each)),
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
                            <td>
                              <GradeLabel grade={calc!.grades[k]} />
                            </td>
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
          /　 ≈ Оценочный грейд · Покупка по минимальной цене GTN.
        </footer>
      </main>
      {title && (
        <Modal title={title} close={close}>
          {target && raw && d ? (
            <PatchEditor
              grades={calc?.grades || {}}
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
              {...ctx}
              id={id}
              qty={stack.at(-1)!.qty}
              setQty={(qty) =>
                nav((prev) =>
                  prev.map((e, i) =>
                    i === prev.length - 1 ? { ...e, qty } : e,
                  ),
                )
              }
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
                    Пресеты и отметки доступности этого персонажа будут удалены.
                    Остальные персонажи и общая база сохранятся.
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
              {["Доступность", "Общая база"].includes(panel) && (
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
                  <div className="line dbtools">
                    <Select
                      options={[
                        "Предметы",
                        "Без грейда",
                        "Рецепты",
                        "Миссии",
                        "Поправки",
                        "Неполные данные",
                      ]}
                      value={category}
                      onChange={(x) => {
                        chooseCategory(x);
                        more(100);
                      }}
                    />
                    <span>{records.length} записей</span>
                    <div className="spacer" />
                    <button onClick={() => edit("item:new")}>＋ Предмет</button>
                    <button onClick={() => edit("job:new:choose")}>
                      ＋ Рецепт
                    </button>
                    <button onClick={() => edit("job:new")}>＋ Миссия</button>
                  </div>
                  {records.slice(0, visible).map((r) => (
                    <div
                      key={r.key}
                      className="line dbrow"
                      title={"ID " + r.key.split(":")[1]}
                    >
                      {r.id && r.key.startsWith("item:") ? (
                        link(r.id)
                      ) : (
                        <span>
                          {r.id && <Icon item={d.items[r.id]} />} {r.name}
                        </span>
                      )}
                      <div className="spacer" />
                      {r.reason}
                      {r.id && (
                        <span>
                          Грейд <GradeLabel grade={calc?.grades[r.id]} />
                        </span>
                      )}
                      <button onClick={() => edit(r.key)}>
                        {indicator(r.key)} Изменить
                      </button>
                    </div>
                  ))}
                  {records.length > visible && (
                    <button onClick={() => more(visible + 100)}>
                      Показать ещё
                    </button>
                  )}
                </>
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
