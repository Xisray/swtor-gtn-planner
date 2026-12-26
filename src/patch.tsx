import { useState } from "react";
import { equal, checkRecord, type Patch } from "./model";
import type { Base } from "./engine";
export function PatchEditor({
  target,
  base,
  d,
  fixes,
  save,
}: {
  target: string;
  base: Base;
  d: Base;
  fixes: Record<string, Patch>;
  save: (fixes: Record<string, Patch>) => void;
}) {
  const [type, id, output] = target.split(":"),
    add = id === "new";
  const original: any = (type === "item" ? base.items : base.jobs)[id] || {};
  const prev = fixes[target];
  const current: any =
    (type === "item" ? d.items : d.jobs)[id] ||
    (type === "item"
      ? { id: add ? "" : id, name: "" }
      : {
          id: "",
          name: "",
          skill: output ? "artifice" : "archaeology",
          skillLevel: 1,
          timeMs: 60000,
          locked: false,
          grade: 1,
          ...(output
            ? {
                itemId: output,
                quantity: 1,
                materials: [{ id: "", quantity: 1 }],
              }
            : {
                cost: 0,
                normal: [{ id: "", amount: "1–2", percent: "100%" }],
              }),
        });
  const { icon, quality, ...editable } = current;
  const [value, set] = useState(JSON.stringify(editable, null, 2));
  function commit() {
    try {
      const obj = JSON.parse(value);
      if (!add && id !== obj.id) throw Error("Нельзя менять ID");
      const k = type + ":" + obj.id;
      if (add && (type === "item" ? d.items : d.jobs)[obj.id])
        throw Error("ID уже существует");
      const fields: Record<string, any> = {},
        old: Record<string, any> = {};
      for (const key of type === "item"
        ? ["name"]
        : [
            "name",
            "skill",
            "skillLevel",
            "timeMs",
            "grade",
            "locked",
            "quantity",
            "itemId",
            "materials",
            "cost",
            "normal",
          ]) {
        if (obj[key] !== undefined && !equal(obj[key], original[key])) {
          fields[key] = obj[key];
          old[key] =
            prev && key in prev.old ? prev.old[key] : (original[key] ?? null);
        }
      }
      checkRecord({ ...original, ...fields, id: obj.id }, type);
      const next = { ...fixes };
      if (Object.keys(fields).length)
        next[k] = { fields, old, patch: prev?.patch || base.patch };
      else delete next[k];
      save(next);
    } catch (e) {
      alert(String(e));
    }
  }
  return (
    <>
      <p>
        Версия {base.patch} · ID в кавычках. Время в мс. Списки состава и наград
        заменяются целиком.
      </p>
      <textarea rows={18} value={value} onChange={(e) => set(e.target.value)} />
      {prev &&
        Object.entries(prev.fields).map(([k, v]) => (
          <section key={k}>
            <strong>Ваша правка · {k}</strong> {JSON.stringify(v)}
            {!equal(prev.old[k], original[k] ?? null) && (
              <p>
                Было в {prev.patch} {JSON.stringify(prev.old[k])} → Сейчас{" "}
                {JSON.stringify(original[k])}
              </p>
            )}
            <button
              onClick={() => {
                try {
                  set(
                    JSON.stringify(
                      { ...JSON.parse(value), [k]: original[k] },
                      null,
                      2,
                    ),
                  );
                } catch {
                  alert("Проверьте JSON");
                }
              }}
            >
              Вернуть исходное
            </button>
          </section>
        ))}
      <button className="primary" onClick={commit}>
        Сохранить
      </button>
      {prev && (
        <button
          onClick={() => {
            const next = { ...fixes };
            delete next[target];
            save(next);
          }}
        >
          Удалить поправку
        </button>
      )}
    </>
  );
}
