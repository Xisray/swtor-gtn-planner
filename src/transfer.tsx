import { useState } from "react";
import { checkDB, key, type DB } from "./model";
import { servers } from "./storage";
import { Select, Editor, Icon } from "./ui";
import type { Base, Hero, Counts } from "./engine";
const kinds = [
  "Полная копия",
  "Сервер",
  "Персонаж",
  "Склад",
  "Пресеты",
  "Общая база",
];
const actions = ["Оставить", "Заменить", "Создать копию"];
export function Transfer({
  db,
  h,
  apply,
  base,
}: {
  db: DB;
  h?: Hero;
  apply: (db: DB, owner?: string) => void;
  base?: Base;
}) {
  const [kind, pick] = useState(kinds[0]),
    [file, read] = useState<any>(),
    [replace, set] = useState(false),
    [owner, select] = useState(""),
    [all, choose] = useState(actions[0]),
    [decisions, decide] = useState<Record<string, string>>({}),
    [created, create] = useState<Hero>();
  const s = db.server;
  function download() {
    const data = [db, db.servers[s], h, h?.stock, h?.presets, db.fixes][
      kinds.indexOf(kind)
    ];
    const url = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            { version: 1, kind, server: s, owner: h?.name, data },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "GTN-" + kind + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function reset() {
    read(undefined);
    set(false);
    decide({});
    create(undefined);
    choose(actions[0]);
  }
  function prepare() {
    if (!file) return null;
    const { server, data } = file,
      i = kinds.indexOf(file.kind);
    if (
      i < 0 ||
      file.version !== 1 ||
      (file.owner !== undefined && typeof file.owner !== "string") ||
      !servers.includes(server) ||
      !data ||
      typeof data !== "object" ||
      Array.isArray(data)
    )
      throw Error("Неизвестный формат");
    const next = structuredClone(db),
      target = next.servers[server],
      conflicts: string[] = [];
    let added = 0,
      same = 0,
      stock: Counts | undefined,
      needs = false;
    function count(a: object, b: object) {
      for (const k of Object.keys(b)) Object.hasOwn(a, k) ? same++ : added++;
    }
    function heroes(s: string, list: Hero[]) {
      const dest = next.servers[s].heroes;
      for (const x of list) {
        const n = dest.findIndex((y) => y.name === x.name);
        if (n < 0) {
          dest.push(x);
          added++;
          continue;
        }
        same++;
        const k = s + " / " + x.name;
        conflicts.push(k);
        const action = decisions[k] || all;
        if (action === actions[1]) dest[n] = x;
        if (action === actions[2]) {
          let z = 2;
          while (dest.some((y) => y.name === x.name + " " + z)) z++;
          dest.push({ ...x, name: x.name + " " + z });
        }
      }
    }
    if (i === 0 || i === 5) {
      const fixes = i === 0 ? data.fixes : data;
      if (!base && Object.keys(fixes).length)
        throw Error("Для проверки поправок дождитесь загрузки каталога");
      count(db.fixes, fixes);
      next.fixes = replace ? fixes : { ...next.fixes, ...fixes };
    }
    if (i < 2) {
      if (i === 0) checkDB(data, base);
      for (const name of i === 0 ? servers : [server]) {
        const incoming = i === 0 ? data.servers[name] : data;
        heroes(name, incoming.heroes);
        next.servers[name].fee = incoming.fee;
        if (replace) next.servers[name] = incoming;
      }
      if (replace && i === 0) Object.assign(next, data);
    }
    if (i === 2) {
      heroes(server, [data]);
      if (replace && same)
        next.servers[server].heroes = target.heroes
          .filter((x) => x.name !== data.name)
          .concat(data);
    }
    if (i === 3 || i === 4) {
      if (created && owner === created.name)
        target.heroes.push(structuredClone(created));
      const dest = target.heroes.find((x) => x.name === owner);
      if (!dest) needs = true;
      else if (i === 3) {
        count(dest.stock, data);
        stock = replace ? ({ ...data } as Counts) : { ...dest.stock };
        if (!replace)
          for (const [k, n] of Object.entries(data as Counts)) {
            if (!Number.isSafeInteger(n) || n < 0)
              throw Error("Неверное количество");
            stock[k] = (stock[k] || 0) + n;
          }
        dest.stock = stock;
      } else {
        count(dest.presets, data);
        dest.presets = replace ? data : { ...dest.presets, ...data };
      }
    }
    if (i > 0 && i < 5) next.server = server;
    checkDB(next, base);
    return { next, added, same, conflicts, stock, needs, i };
  }
  let p,
    error = "";
  try {
    p = prepare();
  } catch (e) {
    error = String(e);
  }
  const list = p ? db.servers[file.server].heroes.map((x) => x.name) : [];
  if (created) list.push(created.name);
  return (
    <>
      <h3>Экспорт JSON</h3>
      <div className="line">
        <Select value={kind} options={kinds} onChange={pick} />
        <button
          disabled={!h && [2, 3, 4].includes(kinds.indexOf(kind))}
          onClick={download}
        >
          Скачать
        </button>
      </div>
      <h3>Импорт JSON</h3>
      <input
        type="file"
        accept=".json"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          reset();
          try {
            const x = JSON.parse(await f.text());
            select(x.owner || "");
            read(x);
          } catch {
            alert("Ошибка JSON");
          }
        }}
      />
      {error && <p className="bad">{error}</p>}
      {p && (
        <>
          <h3>
            {file.kind} · {p.i === 0 || p.i === 5 ? "Все серверы" : file.server}{" "}
            {[2, 3, 4].includes(p.i) && file.owner}
          </h3>
          <p>
            Новых {p.added} · совпадений {p.same}
          </p>
          <Select
            options={[
              p.i === 3 ? "Добавить к запасам" : "Объединить",
              "Заменить",
            ]}
            value={
              replace
                ? "Заменить"
                : p.i === 3
                  ? "Добавить к запасам"
                  : "Объединить"
            }
            onChange={(x) => {
              set(x === "Заменить");
              decide({});
              choose(actions[0]);
            }}
          />
          {[3, 4].includes(p.i) && (
            <>
              <p>Владелец</p>
              <Select
                options={["", ...list]}
                names={["Создать персонажа", ...list]}
                value={list.includes(owner) ? owner : ""}
                onChange={select}
              />
              {p.needs && (
                <Editor
                  save={(x) => {
                    if (list.includes(x.name)) return alert("Имя занято");
                    create(x);
                    select(x.name);
                  }}
                />
              )}
            </>
          )}
          {!replace && !!p.conflicts.length && (
            <>
              <p>Для всех совпадений</p>
              <Select
                value={all}
                options={actions}
                onChange={(x) => {
                  choose(x);
                  decide({});
                }}
              />
              {p.conflicts.map((k) => (
                <p key={k}>
                  {k}{" "}
                  <Select
                    options={actions}
                    value={decisions[k] || all}
                    onChange={(x) => decide({ ...decisions, [k]: x })}
                  />
                </p>
              ))}
            </>
          )}
          {p.stock &&
            Object.entries(p.stock).map(([k, n]) => (
              <p key={k}>
                <Icon item={base?.items[k]} />
                {base?.items[k]?.name || k} → {n}
              </p>
            ))}
          <p>Перед применением сохранится резервная копия.</p>
          <button
            className="primary"
            disabled={p.needs}
            onClick={() => {
              localStorage.setItem(key + "-backup", JSON.stringify(db));
              apply(p!.next, [3, 4].includes(p!.i) ? owner : undefined);
            }}
          >
            Применить импорт
          </button>
        </>
      )}
      {localStorage.getItem(key + "-backup") && (
        <p>
          <button
            onClick={() => {
              if (confirm("Вернуть данные до импорта?")) {
                const backup = JSON.parse(
                  localStorage.getItem(key + "-backup")!,
                );
                checkDB(backup);
                apply(backup);
              }
            }}
          >
            Восстановить предыдущую копию
          </button>
        </p>
      )}
    </>
  );
}
