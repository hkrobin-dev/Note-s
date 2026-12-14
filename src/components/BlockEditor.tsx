"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, Trash2 } from "lucide-react";
import { uid, type Block, type BlockType } from "@/lib/client";

const TYPES: { type: BlockType; label: string; short: string; keys: string[] }[] = [
  { type: "p", label: "Text", short: "Aa", keys: ["text", "paragraph"] },
  { type: "h1", label: "Heading 1", short: "H1", keys: ["h1", "heading", "title"] },
  { type: "h2", label: "Heading 2", short: "H2", keys: ["h2", "heading"] },
  { type: "h3", label: "Heading 3", short: "H3", keys: ["h3", "heading"] },
  { type: "todo", label: "To-do", short: "☑", keys: ["todo", "check", "task"] },
  { type: "bullet", label: "Bullet list", short: "•", keys: ["bullet", "list", "ul"] },
  { type: "number", label: "Numbered list", short: "1.", keys: ["number", "list", "ol"] },
  { type: "quote", label: "Quote", short: "❝", keys: ["quote"] },
  { type: "callout", label: "Callout", short: "💡", keys: ["callout", "note", "tip"] },
  { type: "code", label: "Code", short: "</>", keys: ["code"] },
  { type: "divider", label: "Divider", short: "—", keys: ["divider", "line", "hr"] },
];

const LIST: BlockType[] = ["bullet", "number", "todo"];
const SHORTCUTS: [RegExp, BlockType][] = [
  [/^#\s/, "h1"],
  [/^##\s/, "h2"],
  [/^###\s/, "h3"],
  [/^[-*]\s/, "bullet"],
  [/^1[.)]\s/, "number"],
  [/^\[\s?\]\s/, "todo"],
  [/^>\s/, "quote"],
  [/^!\s/, "callout"],
  [/^```/, "code"],
];

function autosize(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

export function BlockEditor({ blocks, onChange }: { blocks: Block[]; onChange: (b: Block[]) => void }) {
  const refs = useRef(new Map<string, HTMLTextAreaElement | HTMLButtonElement>());
  const pendingFocus = useRef<{ id: string; pos: number } | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const blurTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const list = blocks.length ? blocks : [{ id: "first", type: "p" as BlockType, text: "" }];

  useLayoutEffect(() => {
    refs.current.forEach((el) => el instanceof HTMLTextAreaElement && autosize(el));
    const pf = pendingFocus.current;
    if (!pf) return;
    pendingFocus.current = null;
    const el = refs.current.get(pf.id);
    if (!el) return;
    el.focus();
    if (el instanceof HTMLTextAreaElement) {
      const pos = Math.min(pf.pos, el.value.length);
      el.setSelectionRange(pos, pos);
    }
  });

  const commit = useCallback((next: Block[], focus?: { id: string; pos: number }) => {
    if (focus) pendingFocus.current = focus;
    onChange(next);
  }, [onChange]);

  const update = (id: string, patch: Partial<Block>) =>
    commit(list.map((b) => (b.id === id ? { ...b, ...patch } : b)));

  const setType = (id: string, type: BlockType, textOverride?: string) => {
    const i = list.findIndex((b) => b.id === id);
    if (i < 0) return;
    const cur = textOverride === undefined ? list[i] : { ...list[i], text: textOverride };
    if (type === "divider") {
      const next = [...list];
      next[i] = { id: cur.id, type: "divider", text: "" };
      const after: Block = { id: uid(), type: "p", text: cur.text };
      next.splice(i + 1, 0, after);
      commit(next, { id: after.id, pos: 0 });
      return;
    }
    const nb: Block = { id: cur.id, type, text: cur.text, ...(type === "todo" ? { checked: cur.checked ?? false } : {}) };
    commit(list.map((b) => (b.id === id ? nb : b)), { id, pos: cur.text.length });
  };

  const move = (id: string, dir: -1 | 1) => {
    const i = list.findIndex((b) => b.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    commit(next, { id, pos: 9999 });
  };

  const remove = (id: string) => {
    const i = list.findIndex((b) => b.id === id);
    if (i < 0) return;
    const next = list.filter((b) => b.id !== id);
    if (!next.length) next.push({ id: uid(), type: "p", text: "" });
    const target = next[Math.max(0, i - 1)];
    commit(next, { id: target.id, pos: target.text.length });
  };

  const onInput = (b: Block, value: string) => {
    if (b.type === "p" || b.type === "bullet") {
      for (const [re, type] of SHORTCUTS) {
        if (re.test(value) && !(b.type === "bullet" && type === "bullet")) {
          const text = value.replace(re, "");
          if (type === "code" && b.type !== "p") break;
          const nb: Block = { id: b.id, type, text, ...(type === "todo" ? { checked: false } : {}) };
          commit(list.map((x) => (x.id === b.id ? nb : x)), { id: b.id, pos: 0 });
          return;
        }
      }
      if (b.type === "p" && value === "---") return setType(b.id, "divider");
    }
    update(b.id, { text: value });
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>, b: Block, i: number) => {
    const el = e.currentTarget;
    const start = el.selectionStart;
    const end = el.selectionEnd;

    if (e.key === "Enter" && !e.shiftKey && b.type !== "code") {
      if (slashOpen(b)) return; // handled by slash menu click
      e.preventDefault();
      // empty list item → leave the list
      if (LIST.includes(b.type) && b.text === "") return setType(b.id, "p");
      const before = b.text.slice(0, start);
      const after = b.text.slice(end);
      const nextType: BlockType = LIST.includes(b.type) ? b.type : "p";
      const nb: Block = { id: uid(), type: nextType, text: after, ...(nextType === "todo" ? { checked: false } : {}) };
      const next = [...list];
      next[i] = { ...b, text: before };
      next.splice(i + 1, 0, nb);
      commit(next, { id: nb.id, pos: 0 });
      return;
    }

    if (e.key === "Backspace" && start === 0 && end === 0) {
      if (b.type !== "p") {
        e.preventDefault();
        return setType(b.id, "p");
      }
      if (i === 0) return;
      e.preventDefault();
      const prev = list[i - 1];
      if (prev.type === "divider") {
        commit(list.filter((x) => x.id !== prev.id), { id: b.id, pos: 0 });
        return;
      }
      const next = list.filter((x) => x.id !== b.id).map((x) => (x.id === prev.id ? { ...x, text: x.text + b.text } : x));
      commit(next, { id: prev.id, pos: prev.text.length });
      return;
    }

    if (e.key === "ArrowUp" && start === 0 && i > 0) {
      e.preventDefault();
      pendingFocus.current = { id: list[i - 1].id, pos: 9999 };
      onChange([...list]);
    }
    if (e.key === "ArrowDown" && end === b.text.length && i < list.length - 1) {
      e.preventDefault();
      pendingFocus.current = { id: list[i + 1].id, pos: 0 };
      onChange([...list]);
    }
  };

  const slashOpen = (b: Block) => b.text.startsWith("/") && !b.text.includes(" ") && focused === b.id && b.type !== "code";

  const onFocus = (id: string) => {
    clearTimeout(blurTimer.current);
    setFocused(id);
  };
  const onBlur = () => {
    blurTimer.current = setTimeout(() => setFocused(null), 120);
  };

  let numberIdx = 0;
  const focusedBlock = list.find((b) => b.id === focused);

  return (
    <div className="blocks">
      {list.map((b, i) => {
        numberIdx = b.type === "number" ? (list[i - 1]?.type === "number" ? numberIdx + 1 : 1) : 0;
        const setRef = (el: HTMLTextAreaElement | HTMLButtonElement | null) => {
          if (el) refs.current.set(b.id, el);
          else refs.current.delete(b.id);
        };

        if (b.type === "divider") {
          return (
            <button
              key={b.id}
              ref={setRef}
              className={`block-divider ${focused === b.id ? "sel" : ""}`}
              onFocus={() => onFocus(b.id)}
              onBlur={onBlur}
              onKeyDown={(e) => {
                if (e.key === "Backspace" || e.key === "Delete") remove(b.id);
              }}
              aria-label="Divider"
            >
              <hr />
            </button>
          );
        }

        const q = slashOpen(b) ? b.text.slice(1).toLowerCase() : null;
        const options = q !== null ? TYPES.filter((t) => !q || t.keys.some((k) => k.startsWith(q)) || t.label.toLowerCase().includes(q)) : [];

        return (
          <div key={b.id} className={`block block-${b.type} ${b.type === "todo" && b.checked ? "checked" : ""}`}>
            {b.type === "todo" && (
              <button
                className={`check ${b.checked ? "on" : ""}`}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => update(b.id, { checked: !b.checked })}
                aria-label={b.checked ? "Uncheck" : "Check"}
              >
                {b.checked && <Check size={14} strokeWidth={3} />}
              </button>
            )}
            {b.type === "bullet" && <span className="marker">•</span>}
            {b.type === "number" && <span className="marker">{numberIdx}.</span>}
            {b.type === "callout" && <span className="marker">💡</span>}
            <textarea
              ref={setRef}
              rows={1}
              value={b.text}
              spellCheck={b.type !== "code"}
              placeholder={
                focused === b.id && b.type === "p" && !b.text
                  ? "Type '/' for blocks, '#' heading, '-' list, '[]' to-do"
                  : b.type === "h1" || b.type === "h2" || b.type === "h3"
                    ? "Heading"
                    : b.type === "todo"
                      ? "To-do"
                      : b.type === "p"
                        ? ""
                        : "…"
              }
              onChange={(e) => {
                onInput(b, e.target.value);
                autosize(e.target);
              }}
              onKeyDown={(e) => onKeyDown(e, b, i)}
              onFocus={() => onFocus(b.id)}
              onBlur={onBlur}
            />
            {q !== null && options.length > 0 && (
              <div className="slash glass">
                {options.map((t) => (
                  <button
                    key={t.type}
                    onPointerDown={(e) => e.preventDefault()}
                    onClick={() => setType(b.id, t.type, "")}
                  >
                    <span className="short">{t.short}</span>
                    {t.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}

      {/* tap empty space at the end to add a block */}
      <button
        className="blocks-tail"
        aria-label="Add block"
        onClick={() => {
          const last = list[list.length - 1];
          if (last.type === "p" && !last.text) {
            pendingFocus.current = { id: last.id, pos: 0 };
            onChange([...list]);
          } else {
            const nb: Block = { id: uid(), type: "p", text: "" };
            commit([...list, nb], { id: nb.id, pos: 0 });
          }
        }}
      />

      {focusedBlock && (
        <div className="block-toolbar glass" onPointerDown={(e) => e.preventDefault()}>
          {TYPES.map((t) => (
            <button key={t.type} className={focusedBlock.type === t.type ? "on" : ""} onClick={() => setType(focusedBlock.id, t.type)} title={t.label}>
              {t.short}
            </button>
          ))}
          <span className="sep" />
          <button onClick={() => move(focusedBlock.id, -1)} aria-label="Move up">
            <ArrowUp size={16} />
          </button>
          <button onClick={() => move(focusedBlock.id, 1)} aria-label="Move down">
            <ArrowDown size={16} />
          </button>
          <button onClick={() => remove(focusedBlock.id)} aria-label="Delete block">
            <Trash2 size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
