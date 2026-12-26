import { useState } from "react";
import { checkDB, key, type DB } from "./model";
import { servers } from "./storage";
import { Select } from "./ui";
import type { Base } from "./engine";
const kinds = ["Полная копия", "Сервер", "Общая база"];
export function Transfer({
  db,

  apply,
  base,
}: {
  db: DB;

  apply: (db: DB) => void;
  base?: Base;
}) {
  const [kind, pick] = useState(kinds[0]),
    [file, read] = useState<any>(),
    [replace, set] = useState(false);
  const s = db.server;
  function download() {
    const data = [db, db.servers[s], db.fixes][kinds.indexOf(kind)];
    const url = URL.createObjectURL(
      new Blob(
        [JSON.stringify({ version: 1, kind, server: s, data }, null, 2)],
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
  }
  function prepare() {
    if (!file) return null;
    const { server, kind } = file,
      data = structuredClone(file.data);
    const i = kinds.indexOf(kind);
    if (
      i < 0 ||
      file.version !== 1 ||
      !servers.includes(server) ||
      !data ||
      typeof data !== "object" ||
      Array.isArray(data)
    )
      throw Error("Неизвестный формат");
    const next = structuredClone(db);
    let added = 0,
      same = 0;
    function count(dest: object, incoming: object) {
      for (const k of Object.keys(incoming))
        Object.hasOwn(dest, k) ? same++ : added++;
    }
    if (i !== 1) {
      const fixes = i === 0 ? data.fixes : data;
      if (!base && Object.keys(fixes).length)
        throw Error("Дождитесь загрузки каталога");
      count(db.fixes, fixes);
      next.fixes = replace ? fixes : { ...next.fixes, ...fixes };
    }
    if (i !== 2) {
      const imported = i === 0 ? data : structuredClone(db);
      if (i === 1) imported.servers[server] = data;
      checkDB(imported, base);
      for (const name of i === 0 ? servers : [server]) {
        const incoming = imported.servers[name],
          current = db.servers[name];
        count(current.skills, incoming.skills);
        next.servers[name] = replace
          ? incoming
          : {
              fee: incoming.fee,
              skills: { ...current.skills, ...incoming.skills },
              known: [
                ...new Set<string>([...current.known, ...incoming.known]),
              ],
            };
      }
      next.server = i === 0 ? imported.server : server;
      if (i === 0) next.filter = imported.filter;
    }
    checkDB(next, base);
    return { next, added, same, i };
  }
  let p,
    error = "";
  try {
    p = prepare();
  } catch (e) {
    error = String(e);
  }
  return (
    <>
      <h3>Экспорт JSON</h3>
      <div className="line">
        <Select value={kind} options={kinds} onChange={pick} />
        <button onClick={download}>Скачать</button>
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
            {file.kind} ·{" "}
            {p.i === 0 || p.i === 2 ? "Все серверы" : file.server}{" "}
          </h3>
          <p>
            Новых {p.added} · совпадений {p.same}
          </p>
          <Select
            options={["Объединить", "Заменить"]}
            value={replace ? "Заменить" : "Объединить"}
            onChange={(x) => {
              set(x === "Заменить");
            }}
          />
          <p>Перед применением сохранится резервная копия.</p>
          <button
            className="primary"

            onClick={() => {
              localStorage.setItem(key + "-backup", JSON.stringify(db));
              apply(p!.next);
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
