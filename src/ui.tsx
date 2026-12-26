import { useState, type ReactNode } from "react";
import { groups, type Hero, type Item } from "./engine";
import { label } from "./model";
export function Icon({ item }: { item?: Partial<Item> }) {
  const s = item?.icon || "";
  const url = s.startsWith("https://swtorfiles.jedipedia.net/")
    ? s
    : s
      ? "https://swtorfiles.jedipedia.net/icons/52/" +
        encodeURIComponent(s.toLowerCase().replace(/\.png$/, "")) +
        ".png"
      : "";
  const [bad, set] = useState("");
  return (
    <span className={"icon q" + item?.quality}>
      {url && url !== bad ? (
        <img loading="lazy" src={url} alt="" onError={() => set(url)} />
      ) : (
        <svg viewBox="0 0 32 32">
          <path
            d="M5 10 16 4 27 10V22L16 28 5 22Z M5 10 16 16 27 10 M16 16V28"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
        </svg>
      )}
    </span>
  );
}
export function Select({
  value,
  options,
  onChange,
  names = options,
}: {
  value: string;
  options: string[];
  onChange: (s: string) => void;
  names?: string[];
}) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((s, i) => (
        <option value={s} key={s}>
          {names[i]}
        </option>
      ))}
    </select>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  return (
    <dialog
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button aria-label="Закрыть" onClick={close}>
          ✕
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function Editor({
  hero,
  save,
}: {
  hero?: Hero;
  save: (h: Hero) => void;
}) {
  const [chosen, set] = useState(
    Object.values(groups).map(
      (g) => g.find((s) => hero?.skills[s] != null) || g[0],
    ),
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const name = String(f.get("name")).trim();
        if (name)
          save({
            known: [],
            stock: {},
            presets: {},
            ...hero,
            name,
            skills: Object.fromEntries(
              chosen.map((s, i) => [s, Number(f.get("level" + i))]),
            ),
          });
      }}
    >
      <label>
        Имя персонажа
        <input
          required
          name="name"
          maxLength={60}
          defaultValue={hero?.name}
          placeholder="Введите имя"
        />
      </label>
      {Object.entries(groups).map(([group, list], i) => (
        <div className="skill" key={group}>
          <Icon item={{ icon: skillIcon(chosen[i]) }} />
          <label>
            {group}
            <Select
              value={chosen[i]}
              options={list}
              names={list.map(label)}
              onChange={(x) => set(chosen.map((v, n) => (n === i ? x : v)))}
            />
          </label>
          <label>
            Навык
            <input
              name={"level" + i}
              key={chosen[i]}
              type="number"
              min="0"
              max="700"
              required
              defaultValue={hero?.skills[chosen[i]] ?? 1}
            />
          </label>
        </div>
      ))}
      <button className="primary">
        {hero ? "Сохранить" : "Создать персонажа"}　→
      </button>
    </form>
  );
}

export const skillIcon = (s: string) =>
  (
    ({
      armormech: "armortech",
      armstech: "rifles",
      investigation: "research",
    }) as Record<string, string>
  )[s] || s.replaceAll("-", "");
