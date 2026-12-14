/**
 * NVIDIA NIM (OpenAI-compatible) client. Any OpenAI-compatible provider works by
 * changing AI_BASE_URL / AI_API_KEY / AI_CHAT_MODEL / AI_EMBED_MODEL.
 * Keys stay on the server — never NEXT_PUBLIC_*.
 */
export function aiConfig() {
  const baseUrl = (process.env.AI_BASE_URL || process.env.NVIDIA_BASE_URL || "https://integrate.api.nvidia.com/v1").replace(/\/+$/, "");
  return {
    baseUrl,
    apiKey: process.env.AI_API_KEY || process.env.NVIDIA_API_KEY || "",
    chatModel: process.env.AI_CHAT_MODEL || process.env.NVIDIA_CHAT_MODEL || "nvidia/nemotron-3.5-bolt-e4b",
    embedModel: process.env.AI_EMBED_MODEL || process.env.NVIDIA_EMBED_MODEL || "nvidia/nemotron-3.5-embed-1b",
    embeddings: process.env.AI_EMBEDDINGS !== "off",
    isNvidia: /nvidia\.com/.test(baseUrl),
  };
}

export class AiError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

function friendly(status: number, body: string) {
  if (status === 401 || status === 403) return "The AI key was rejected. Check NVIDIA_API_KEY in Vercel.";
  if (status === 404) return "AI model not found. Check AI_CHAT_MODEL / AI_EMBED_MODEL.";
  if (status === 429) return "The AI service is rate-limiting. Try again in a minute.";
  return `AI service error (${status}): ${body.slice(0, 200)}`;
}

async function post(path: string, body: unknown, signal?: AbortSignal) {
  const cfg = aiConfig();
  if (!cfg.apiKey) throw new AiError("AI is not set up yet. Add NVIDIA_API_KEY in Vercel → Settings → Environment Variables.", 503);
  const res = await fetch(`${cfg.baseUrl}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.apiKey}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
    signal: signal ?? AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new AiError(friendly(res.status, await res.text().catch(() => "")), res.status);
  return res;
}

export async function embed(texts: string[], inputType: "query" | "passage"): Promise<number[][]> {
  const cfg = aiConfig();
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += 32) {
    const batch = texts.slice(i, i + 32);
    const res = await post(
      "/embeddings",
      cfg.isNvidia
        ? { model: cfg.embedModel, input: batch, input_type: inputType, encoding_format: "float", truncate: "END" }
        : { model: cfg.embedModel, input: batch }
    );
    const data = (await res.json()) as { data?: { index?: number; embedding?: number[] }[] };
    const rows = [...(data.data ?? [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    if (rows.length !== batch.length) throw new AiError("Embedding service returned the wrong number of vectors");
    for (const r of rows) {
      if (!Array.isArray(r.embedding)) throw new AiError("Embedding service returned an invalid vector");
      out.push(r.embedding);
    }
  }
  return out;
}

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

/** Stream chat completion text. Hides <think>…</think> reasoning some models emit. */
export async function* chatStream(messages: ChatMessage[], signal?: AbortSignal): AsyncGenerator<string> {
  const cfg = aiConfig();
  const res = await post(
    "/chat/completions",
    { model: cfg.chatModel, messages, stream: true, temperature: 0.3, top_p: 0.9, max_tokens: 1200 },
    signal
  );
  if (!res.body) throw new AiError("AI service returned no response");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let inThink = false;
  let pending = "";

  const filter = (chunk: string) => {
    // Remove <think>...</think> sections even when tags are split across chunks.
    pending += chunk;
    let out = "";
    while (pending) {
      if (inThink) {
        const end = pending.indexOf("</think>");
        if (end === -1) {
          pending = pending.slice(-8);
          return out;
        }
        pending = pending.slice(end + 8);
        inThink = false;
      } else {
        const start = pending.indexOf("<think>");
        if (start === -1) {
          // keep a possible partial "<think" at the end
          const keep = pending.lastIndexOf("<");
          if (keep !== -1 && pending.length - keep < 7) {
            out += pending.slice(0, keep);
            pending = pending.slice(keep);
          } else {
            out += pending;
            pending = "";
          }
          return out;
        }
        out += pending.slice(0, start);
        pending = pending.slice(start + 7);
        inThink = true;
      }
    }
    return out;
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const data = t.slice(5).trim();
      if (data === "[DONE]") {
        if (!inThink && pending) yield pending;
        return;
      }
      try {
        const json = JSON.parse(data) as { choices?: { delta?: { content?: string | null } }[] };
        const text = json.choices?.[0]?.delta?.content;
        if (text) {
          const visible = filter(text);
          if (visible) yield visible;
        }
      } catch {
        // ignore keep-alive / malformed lines
      }
    }
  }
  if (!inThink && pending) yield pending;
}
