import { useEffect, useRef, useId, useState, type ReactNode } from "react";
import { groups, skills, type Counts, type Item } from "./engine";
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
  const [expanded, set] = useState(false),
    [active, mark] = useState(0);
  const box = useRef<HTMLSpanElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  const id = useId(),
    selected = options.indexOf(value);
  function expand() {
    mark(Math.max(0, selected));
    set(true);
  }
  function choose(i: number) {
    if (options[i] !== undefined) onChange(options[i]);
    set(false);
    trigger.current?.focus();
  }
  useEffect(() => {
    if (!expanded) return;
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) set(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [expanded]);
  useEffect(() => {
    if (expanded)
      document
        .getElementById(id + active)
        ?.scrollIntoView({ block: "nearest" });
  }, [active, expanded, id]);
  return (
    <span
      className="choice"
      ref={box}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) set(false);
      }}
    >
      <button
        type="button"
        className="choiceButton"
        ref={trigger}
        role="combobox"
        aria-controls={id}
        aria-expanded={expanded}
        aria-activedescendant={expanded ? id + active : undefined}
        onClick={() => (expanded ? set(false) : expand())}
        onKeyDown={(e) => {
          if (
            [
              "ArrowDown",
              "ArrowUp",
              "Home",
              "End",
              "Escape",
              "Enter",
              " ",
            ].includes(e.key)
          ) {
            if (e.key === "Escape" && !expanded) return;
            e.preventDefault();
            e.stopPropagation();
            if (e.key === "Escape") return set(false);
            if (!expanded) return expand();
            if (e.key === "Enter" || e.key === " ") return choose(active);
            mark(
              e.key === "Home"
                ? 0
                : e.key === "End"
                  ? options.length - 1
                  : (active + (e.key === "ArrowUp" ? -1 : 1) + options.length) %
                    options.length,
            );
          }
        }}
      >
        {names[selected] || "Выберите"}
        <span>▾</span>
      </button>
      {expanded && (
        <span className="choiceList" id={id} role="listbox">
          {options.map((opt, i) => (
            <span
              role="option"
              key={opt}
              id={id + i}
              aria-selected={value === opt}
              className={active === i ? "highlight" : ""}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => mark(i)}
              onClick={(e) => {
                e.preventDefault();
                choose(i);
              }}
            >
              {names[i]}
              {value === opt && <b>✓</b>}
            </span>
          ))}
        </span>
      )}
    </span>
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
export const skillIcon = (s: string) =>
  (
    ({
      armormech: "armortech",
      armstech: "rifles",
      investigation: "research",
    }) as Record<string, string>
  )[s] || s.replaceAll("-", "");

export function Professions({
  selected,
  update,
}: {
  selected: Counts;
  update: (s: Counts) => void;
}) {
  const [expanded, set] = useState(!Object.keys(selected).length);
  function toggle(k: string) {
    const next = { ...selected };
    if (k in next) delete next[k];
    else next[k] = 700;
    update(next);
  }
  return (
    <div className="professions">
      <div className="line">
        <button
          className="filterButton"
          aria-expanded={expanded}
          onClick={() => set(!expanded)}
        >
          Профессии · {Object.keys(selected).length} {expanded ? "▴" : "▾"}
        </button>
        {!expanded &&
          Object.entries(selected).map(([k, n]) => (
            <button key={k} className="skillTag" onClick={() => set(true)}>
              <Icon item={{ icon: skillIcon(k) }} />
              {label(k)} <b>{n}</b>
            </button>
          ))}
        {expanded && (
          <>
            <button
              onClick={() =>
                update(
                  Object.fromEntries(
                    skills.map((k) => [k, selected[k] ?? 700]),
                  ),
                )
              }
            >
              Выбрать все
            </button>
            <button onClick={() => update({})}>Снять все</button>
            <span>Навык от 0 до 700</span>
          </>
        )}
      </div>
      {expanded && (
        <div className="skillGrid">
          {Object.entries(groups).map(([group, list]) => (
            <div key={group}>
              <small>{group}</small>
              {list.map((k) => (
                <div key={k} className="skillRow">
                  <label>
                    <input
                      type="checkbox"
                      checked={k in selected}
                      onChange={() => toggle(k)}
                    />
                    <Icon item={{ icon: skillIcon(k) }} />
                    {label(k)}
                  </label>
                  {k in selected && (
                    <input
                      type="number"
                      aria-label={"Навык " + label(k)}
                      min={0}
                      max={700}
                      value={selected[k]}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) =>
                        update({
                          ...selected,
                          [k]: Math.min(
                            700,
                            Math.max(0, Math.floor(+e.target.value)),
                          ),
                        })
                      }
                    />
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
export function Tooltip({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const hide = () => (el.hidden = true);
    function move(e: PointerEvent) {
      const row = (e.target as Element).closest("tr");
      const data = row?.querySelector(".tipContent");
      if (!data || e.pointerType === "touch") return hide();
      if (el.dataset.id !== row!.dataset.id || el.hidden) {
        el.replaceChildren(data.cloneNode(true));
        el.dataset.id = row!.dataset.id;
      }
      el.hidden = false;
      const w = el.offsetWidth,
        h = el.offsetHeight;
      el.style.left =
        Math.max(6, Math.min(innerWidth - w - 10, e.clientX + 18)) + "px";
      el.style.top =
        Math.max(
          6,
          e.clientY + h + 20 < innerHeight
            ? e.clientY + 16
            : e.clientY - h - 12,
        ) + "px";
    }
    const parent = el.parentElement!;
    parent.addEventListener("pointermove", move);
    parent.addEventListener("pointerleave", hide);
    document.addEventListener("scroll", hide, true);
    document.addEventListener("keydown", hide);
    document.addEventListener("click", hide);
    return () => {
      parent.removeEventListener("pointermove", move);
      parent.removeEventListener("pointerleave", hide);
      document.removeEventListener("scroll", hide, true);
      document.removeEventListener("keydown", hide);
      document.removeEventListener("click", hide);
    };
  }, []);
  return (
    <div className="scroll">
      {children}
      <div hidden ref={ref} className="gameTip" role="tooltip" />
    </div>
  );
}
