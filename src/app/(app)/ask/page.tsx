"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowUp, Eraser, Sparkles, Square } from "lucide-react";

type Source = { ref: string; kind: string; title: string; url: string; date: string };
type Msg = { role: "user" | "assistant"; content: string; sources?: Source[]; error?: string; note?: string | null };

const SUGGESTIONS = [
  "How much did I spend on food this month?",
  "Which habits am I doing best at?",
  "What's overdue and what should I do first?",
  "Summarize what I wrote this week",
  "How is my money compared to last month?",
  "What's left in my projects?",
];
const KIND_ICON: Record<string, string> = { note: "📝", page: "📄", task: "✅", project: "🗺️", money: "💸" };

export default function AskPage() {
  return (
    <Suspense>
      <Ask />
    </Suspense>
  );
}

function Ask() {
  const params = useSearchParams();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const asked = useRef(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("mdn:chat") || "[]");
      if (Array.isArray(saved)) setMsgs(saved);
    } catch {}
  }, []);

  useEffect(() => {
    if (!busy) localStorage.setItem("mdn:chat", JSON.stringify(msgs.slice(-30)));
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs, busy]);

  useEffect(() => {
    const q = params.get("q");
    if (q && !asked.current) {
      asked.current = true;
      send(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  async function send(text?: string) {
    const question = (text ?? input).trim();
    if (!question || busy) return;
    setInput("");
    const history = msgs.filter((m) => !m.error).slice(-6).map(({ role, content }) => ({ role, content }));
    setMsgs((m) => [...m, { role: "user", content: question }, { role: "assistant", content: "" }]);
    setBusy(true);
    const ctrl = new AbortController();
    abort.current = ctrl;

    const patch = (fn: (m: Msg) => Msg) =>
      setMsgs((all) => {
        const copy = [...all];
        copy[copy.length - 1] = fn(copy[copy.length - 1]);
        return copy;
      });

    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, history }),
        signal: ctrl.signal,
      });
      if (res.status === 401) location.href = "/login";
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line);
          if (ev.type === "sources") patch((m) => ({ ...m, sources: ev.sources, note: ev.warning }));
          else if (ev.type === "delta") patch((m) => ({ ...m, content: m.content + ev.text }));
          else if (ev.type === "error") patch((m) => ({ ...m, error: ev.message }));
        }
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") patch((m) => ({ ...m, error: (err as Error).message }));
    } finally {
      setBusy(false);
      abort.current = null;
    }
  }

  return (
    <div className="ask">
      <header className="header">
        <div>
          <h1>Ask AI ✨</h1>
          <div className="sub">Answers from your notes, pages, money, habits & projects</div>
        </div>
        {msgs.length > 0 && (
          <button className="icon-btn" onClick={() => !busy && setMsgs([])} aria-label="Clear chat">
            <Eraser size={18} />
          </button>
        )}
      </header>

      {msgs.length === 0 ? (
        <div className="glass card">
          <div className="row" style={{ gap: 12, marginBottom: 14 }}>
            <span className="emoji" style={{ background: "rgba(250,204,21,.18)" }}>
              <Sparkles size={20} color="#facc15" />
            </span>
            <div className="muted" style={{ fontSize: 14 }}>
              I search everything you&apos;ve written and tracked, then answer with sources. Try:
            </div>
          </div>
          <div className="stack" style={{ gap: 8 }}>
            {SUGGESTIONS.map((s) => (
              <button key={s} className="chip" style={{ height: "auto", padding: "10px 14px", textAlign: "left" }} onClick={() => send(s)}>
                {s}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="chat">
          {msgs.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="bubble user">
                {m.content}
              </div>
            ) : (
              <div key={i} className="bubble ai glass">
                {m.content ? (
                  <Markdown text={m.content} sources={m.sources} />
                ) : !m.error ? (
                  <span className="typing">
                    <i />
                    <i />
                    <i />
                  </span>
                ) : null}
                {m.error && <div className="red" style={{ fontSize: 14 }}>⚠️ {m.error}</div>}
                {m.sources && m.sources.length > 0 && m.content && (
                  <details className="sources">
                    <summary>{m.sources.length} sources searched</summary>
                    <div className="chips" style={{ marginTop: 8 }}>
                      {m.sources.map((s) => (
                        <Link key={s.ref} href={s.url} className="chip" style={{ height: 32, fontSize: 12.5 }}>
                          <b>{s.ref}</b> {KIND_ICON[s.kind]} <span className="ellipsis" style={{ maxWidth: 150 }}>{s.title}</span>
                        </Link>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            )
          )}
          <div ref={endRef} />
        </div>
      )}

      <form
        className="ask-bar glass"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <textarea
          rows={1}
          placeholder="Ask about your life…"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            e.target.style.height = "auto";
            e.target.style.height = `${Math.min(140, e.target.scrollHeight)}px`;
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />
        {busy ? (
          <button type="button" className="btn" style={{ width: 44, height: 44, padding: 0 }} onClick={() => abort.current?.abort()} aria-label="Stop">
            <Square size={16} />
          </button>
        ) : (
          <button className="btn primary" style={{ width: 44, height: 44, padding: 0 }} disabled={!input.trim()} aria-label="Send">
            <ArrowUp size={20} />
          </button>
        )}
      </form>
    </div>
  );
}

/** Tiny safe markdown: paragraphs, bullet/numbered lists, headings, **bold**, `code`, and [N1] source chips. */
function Markdown({ text, sources }: { text: string; sources?: Source[] }) {
  const byRef = new Map((sources ?? []).map((s) => [s.ref, s]));
  const inline = (s: string, key: string): React.ReactNode[] =>
    s.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[A-Z]\d{1,2}\](?:\s*\[[A-Z]\d{1,2}\])*)/g).map((part, i) => {
      if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={`${key}${i}`}>{part.slice(2, -2)}</strong>;
      if (/^`[^`]+`$/.test(part)) return <code key={`${key}${i}`}>{part.slice(1, -1)}</code>;
      if (/^\[[A-Z]\d{1,2}\]/.test(part)) {
        return (part.match(/[A-Z]\d{1,2}/g) ?? []).map((ref) => {
          const s = byRef.get(ref);
          return s ? (
            <Link key={`${key}${i}${ref}`} href={s.url} className="cite" title={s.title}>
              {ref}
            </Link>
          ) : (
            <span key={`${key}${i}${ref}`} className="cite">
              {ref}
            </span>
          );
        });
      }
      return part;
    });

  const out: React.ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (!list) return;
    const Tag = list.ordered ? "ol" : "ul";
    out.push(
      <Tag key={`l${out.length}`}>
        {list.items.map((it, i) => (
          <li key={i}>{inline(it, `li${out.length}-${i}-`)}</li>
        ))}
      </Tag>
    );
    list = null;
  };
  text.split("\n").forEach((raw, idx) => {
    const line = raw.trimEnd();
    const bullet = line.match(/^\s*[-*•]\s+(.*)/);
    const num = line.match(/^\s*\d+[.)]\s+(.*)/);
    if (bullet || num) {
      const ordered = Boolean(num);
      if (!list || list.ordered !== ordered) {
        flush();
        list = { ordered, items: [] };
      }
      list.items.push((bullet ?? num)![1]);
      return;
    }
    flush();
    if (!line.trim()) return;
    const h = line.match(/^#{1,4}\s+(.*)/);
    if (h) out.push(<p key={idx} style={{ fontWeight: 750 }}>{inline(h[1], `h${idx}`)}</p>);
    else out.push(<p key={idx}>{inline(line, `p${idx}`)}</p>);
  });
  flush();
  return <div className="md">{out}</div>;
}
