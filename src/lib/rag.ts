import { createHash } from "node:crypto";
import { query } from "./db";
import { aiConfig, embed } from "./ai";
import { getSettings, localNow } from "./queries";
import { habitStats, type HabitLite } from "./habit-stats";

export type Source = { ref: string; kind: string; title: string; url: string; date: string; text: string };

const STOP = new Set(
  "the a an and or but if of to in on at for from by with about as is are was were be been am do does did have has had i me my mine we our you your it its this that these those what which who whom when where why how much many any some all can could should would will shall may might must not no yes there here than then so very just also into over under after before during tell show give list find my please kon koto ki kya amar ami".split(
    " "
  )
);

export function keywords(q: string) {
  const words = q.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const out: string[] = [];
  for (const w of words) {
    const latin = /^[a-z0-9]+$/.test(w);
    if (STOP.has(w) || w.length < (latin ? 3 : 2)) continue;
    if (!out.includes(w)) out.push(w);
  }
  return out.slice(0, 12);
}

type Row = { kind: string; id: number; title: string; text: string; date: string; rank: number };

/** Keyword (full-text, prefix) search across every kind of data, plus the most recent items. */
async function candidates(terms: string[]): Promise<Row[]> {
  const tsq = terms.map((t) => `${t}:*`).join(" | ");
  const has = terms.length > 0;
  const match = (doc: string) => (has ? `to_tsvector('simple', ${doc}) @@ to_tsquery('simple', $1)` : "true");
  const rank = (doc: string) => (has ? `ts_rank(to_tsvector('simple', ${doc}), to_tsquery('simple', $1))` : "0");
  const params = has ? [tsq] : [];

  const sources: { kind: string; sql: (where: string, order: string, limit: number) => string; doc: string }[] = [
    {
      kind: "note",
      doc: "title || ' ' || body",
      sql: (w, o, l) =>
        `SELECT 'note' AS kind, id, title, body AS text, to_char(updated_at, 'YYYY-MM-DD') AS date, ${o} AS rank
         FROM notes WHERE ${w} ORDER BY rank DESC, updated_at DESC LIMIT ${l}`,
    },
    {
      kind: "page",
      doc: "plain",
      sql: (w, o, l) =>
        `SELECT 'page' AS kind, id, title, plain AS text, to_char(updated_at, 'YYYY-MM-DD') AS date, ${o} AS rank
         FROM pages WHERE ${w} ORDER BY rank DESC, updated_at DESC LIMIT ${l}`,
    },
    {
      kind: "task",
      doc: "t.title || ' ' || t.notes || ' ' || COALESCE(p.name, '')",
      sql: (w, o, l) =>
        `SELECT 'task' AS kind, t.id, t.title,
           concat_ws(' · ', CASE WHEN t.done THEN 'done' ELSE t.status END, 'priority ' || t.priority,
             'due ' || to_char(t.due, 'YYYY-MM-DD'), 'project ' || p.name, NULLIF(t.notes, '')) AS text,
           to_char(t.created_at, 'YYYY-MM-DD') AS date, ${o} AS rank
         FROM tasks t LEFT JOIN projects p ON p.id = t.project_id WHERE ${w} ORDER BY rank DESC, t.created_at DESC LIMIT ${l}`,
    },
    {
      kind: "project",
      doc: "p.name || ' ' || p.description",
      sql: (w, o, l) =>
        `SELECT 'project' AS kind, p.id, p.name AS title,
           concat_ws(' · ', 'status ' || p.status, 'start ' || to_char(p.start_date, 'YYYY-MM-DD'),
             'due ' || to_char(p.due_date, 'YYYY-MM-DD'), NULLIF(p.description, '')) AS text,
           to_char(p.created_at, 'YYYY-MM-DD') AS date, ${o} AS rank
         FROM projects p WHERE ${w} ORDER BY rank DESC, p.created_at DESC LIMIT ${l}`,
    },
    {
      kind: "money",
      doc: "category || ' ' || note || ' ' || type",
      sql: (w, o, l) =>
        `SELECT 'money' AS kind, id, category AS title,
           concat_ws(' · ', type, amount::text, NULLIF(note, '')) AS text,
           to_char(date, 'YYYY-MM-DD') AS date, ${o} AS rank
         FROM transactions WHERE ${w} ORDER BY rank DESC, date DESC LIMIT ${l}`,
    },
  ];

  const lists = await Promise.all(
    sources.flatMap((s) => {
      const out = [query<Row>(s.sql("true", "0", s.kind === "money" ? 8 : 4))]; // most recent
      if (has) out.push(query<Row>(s.sql(match(s.doc), rank(s.doc), 12), params));
      return out;
    })
  );

  const seen = new Map<string, Row>();
  for (const r of lists.flat()) {
    const key = `${r.kind}:${r.id}`;
    const prev = seen.get(key);
    if (!prev || r.rank > prev.rank) seen.set(key, { ...r, rank: Number(r.rank) || 0 });
  }
  return [...seen.values()];
}

/** Long pages are cut into chunks; keep the chunks that mention the search words. */
function bestChunk(text: string, terms: string[]) {
  const clean = (text ?? "").replace(/\n{3,}/g, "\n\n").trim();
  if (clean.length <= 1400) return clean;
  const chunks: string[] = [];
  for (let i = 0; i < clean.length; i += 1100) chunks.push(clean.slice(i, i + 1400));
  const score = (c: string) => terms.reduce((s, t) => s + (c.toLowerCase().includes(t) ? 1 : 0), 0);
  return chunks
    .map((c, i) => ({ c, i, s: score(c) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, 2)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.c)
    .join("\n…\n");
}

const cosine = (a: number[], b: number[]) => {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length && i < b.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
};

/** Embeddings are cached in the database by content hash, so each text is embedded once. */
async function embedCached(texts: string[]) {
  const model = aiConfig().embedModel;
  const hashes = texts.map((t) => createHash("sha256").update(`${model}\n${t}`).digest("hex"));
  const cached = await query<{ hash: string; embedding: number[] }>(
    `SELECT hash, embedding FROM ai_embeddings WHERE hash = ANY($1)`,
    [hashes]
  );
  const map = new Map(cached.map((c) => [c.hash, c.embedding.map(Number)]));
  const missing = texts.map((t, i) => ({ t, h: hashes[i] })).filter((x) => !map.has(x.h));
  if (missing.length) {
    const vecs = await embed(missing.map((m) => m.t), "passage");
    await Promise.all(
      missing.map((m, i) => {
        map.set(m.h, vecs[i]);
        return query(`INSERT INTO ai_embeddings (hash, embedding) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [m.h, vecs[i]]);
      })
    );
  }
  return hashes.map((h) => map.get(h)!);
}

const URLS: Record<string, (id: number) => string> = {
  note: () => "/notes",
  page: (id) => `/pages/${id}`,
  task: () => "/tasks",
  project: (id) => `/projects/${id}`,
  money: () => "/money",
};
const PREFIX: Record<string, string> = { note: "N", page: "P", task: "T", project: "J", money: "M" };

export async function retrieve(question: string, limit = 10) {
  const terms = keywords(question);
  const rows = await candidates(terms);
  const docs = rows.map((r) => ({
    ...r,
    body: bestChunk(`${r.title ? `${r.title}\n` : ""}${r.text ?? ""}`, terms),
  }));

  let semantic = false;
  let warning: string | null = null;
  const maxRank = Math.max(0.0001, ...docs.map((d) => d.rank));
  let scored = docs.map((d) => ({ d, score: d.rank / maxRank }));

  const cfg = aiConfig();
  if (cfg.embeddings && cfg.apiKey && docs.length) {
    try {
      const [[qv], dv] = await Promise.all([embed([question], "query"), embedCached(docs.map((d) => d.body.slice(0, 2000)))]);
      scored = docs.map((d, i) => ({ d, score: 0.75 * cosine(qv, dv[i]) + 0.25 * (d.rank / maxRank) }));
      semantic = true;
    } catch (err) {
      warning = `Semantic search unavailable (${(err as Error).message}); used keyword search.`;
    }
  }

  scored.sort((a, b) => b.score - a.score || b.d.date.localeCompare(a.d.date));
  const counters: Record<string, number> = {};
  const sources: Source[] = scored.slice(0, limit).map(({ d }) => {
    counters[d.kind] = (counters[d.kind] ?? 0) + 1;
    return {
      ref: `${PREFIX[d.kind]}${counters[d.kind]}`,
      kind: d.kind,
      title: d.title || (d.kind === "note" ? "Untitled note" : "Untitled"),
      url: URLS[d.kind](d.id),
      date: d.date,
      text: d.body,
    };
  });
  return { sources, semantic, warning, terms };
}

/** Always-on structured facts, so money/habit/project questions get exact numbers. */
export async function lifeFacts() {
  const s = await getSettings();
  const now = localNow(s.timezone);
  const [months, cats, habits, logs, projects, tasks] = await Promise.all([
    query<{ month: string; income: number; expense: number }>(
      `SELECT to_char(date, 'YYYY-MM') AS month,
         COALESCE(SUM(amount) FILTER (WHERE type = 'income'), 0)::float8 AS income,
         COALESCE(SUM(amount) FILTER (WHERE type = 'expense'), 0)::float8 AS expense
       FROM transactions WHERE date >= (date_trunc('month', $1::date) - interval '5 months')
       GROUP BY 1 ORDER BY 1 DESC`,
      [now.date]
    ),
    query<{ month: string; category: string; total: number }>(
      `SELECT to_char(date, 'YYYY-MM') AS month, category, SUM(amount)::float8 AS total
       FROM transactions WHERE type = 'expense' AND date >= (date_trunc('month', $1::date) - interval '2 months')
       GROUP BY 1, 2 ORDER BY 1 DESC, 3 DESC`,
      [now.date]
    ),
    query<HabitLite & { name: string; emoji: string; createdDate: string }>(
      `SELECT id, name, emoji, kind, days, target, created_at AS "createdAt",
              to_char(created_at AT TIME ZONE $1, 'YYYY-MM-DD') AS "createdDate"
       FROM habits WHERE NOT archived`,
      [s.timezone]
    ),
    query<{ habitId: number; date: string; count: number }>(
      `SELECT habit_id AS "habitId", to_char(date, 'YYYY-MM-DD') AS date, count FROM habit_logs
       WHERE date > $1::date - 400`,
      [now.date]
    ),
    query<{ name: string; status: string; due: string | null; total: number; done: number }>(
      `SELECT p.name, p.status, to_char(p.due_date, 'YYYY-MM-DD') AS due,
              COUNT(t.id)::int AS total, COUNT(t.id) FILTER (WHERE t.done)::int AS done
       FROM projects p LEFT JOIN tasks t ON t.project_id = p.id
       WHERE p.status <> 'done' GROUP BY p.id ORDER BY p.due_date NULLS LAST LIMIT 15`
    ),
    query<{ title: string; due: string | null }>(
      `SELECT title, to_char(due, 'YYYY-MM-DD') AS due FROM tasks WHERE NOT done
       ORDER BY due NULLS LAST, created_at DESC LIMIT 25`
    ),
  ]);

  const lines: string[] = [];
  lines.push(`Today is ${now.date} (${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][now.weekday]}), time ${now.time}, timezone ${s.timezone}.`);
  if (s.name) lines.push(`The user's name is ${s.name}.`);
  lines.push(`Currency symbol: ${s.currency}. Monthly budget: ${Number(s.monthlyBudget) > 0 ? s.currency + s.monthlyBudget : "not set"}.`);

  if (months.length) {
    lines.push("\nMONEY BY MONTH (income / expense / balance):");
    for (const m of months) lines.push(`- ${m.month}: ${m.income} / ${m.expense} / ${m.income - m.expense}`);
  }
  if (cats.length) {
    lines.push("\nSPENDING BY CATEGORY (last 3 months):");
    const byMonth = new Map<string, string[]>();
    for (const c of cats) byMonth.set(c.month, [...(byMonth.get(c.month) ?? []), `${c.category} ${c.total}`]);
    for (const [m, list] of byMonth) lines.push(`- ${m}: ${list.join(", ")}`);
  }
  if (habits.length) {
    lines.push("\nHABITS:");
    for (const h of habits) {
      const counts = new Map(logs.filter((l) => l.habitId === h.id).map((l) => [l.date, l.count]));
      const first = [...counts.keys()].sort()[0];
      const st = habitStats(h, counts, now.date, first && first < h.createdDate ? first : h.createdDate);
      const doneToday = counts.get(now.date) ?? 0;
      lines.push(
        h.kind === "quit"
          ? `- ${h.emoji} ${h.name} (quitting): ${st.current} days clean, best ${st.best}, slips in last 30 days ${st.slips30}${doneToday ? ", slipped today" : ""}`
          : `- ${h.emoji} ${h.name} (${h.days.length ? `on weekdays ${h.days.join(",")}` : "daily"}, target ${h.target}/day): today ${doneToday}/${h.target}, streak ${st.current}, best ${st.best}, 30-day rate ${st.rate === null ? "n/a" : Math.round(st.rate * 100) + "%"}`
      );
    }
  }
  if (projects.length) {
    lines.push("\nOPEN PROJECTS:");
    for (const p of projects) lines.push(`- ${p.name} [${p.status}] ${p.done}/${p.total} tasks done${p.due ? `, due ${p.due}` : ""}`);
  }
  if (tasks.length) {
    lines.push("\nOPEN TASKS:");
    for (const t of tasks) lines.push(`- ${t.title}${t.due ? ` (due ${t.due}${t.due < now.date ? ", OVERDUE" : ""})` : ""}`);
  }
  return lines.join("\n");
}
