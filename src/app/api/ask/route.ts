import { chatStream, type ChatMessage } from "@/lib/ai";
import { BadRequest, handle, readJson, str } from "@/lib/http";
import { lifeFacts, retrieve } from "@/lib/rag";

export const maxDuration = 60;

const SYSTEM = `You are the private assistant inside "My Daily Notes", a personal app with the user's notes, Notion-style pages, money (expenses/income), habits, projects and tasks.
Rules:
- Answer ONLY from the LIFE FACTS and SOURCES below. If the answer isn't there, say so briefly and suggest what to write down.
- Cite sources inline with their ref in square brackets, e.g. [N1] or [P2]. Never invent refs.
- Use exact numbers from the facts for money/habit questions; use the currency symbol given.
- Be concise and warm. Use short bullet lists when listing. Reply in the same language the user writes in (English, Bangla or Banglish).`;

/**
 * POST { question, history? } → newline-delimited JSON stream:
 *   {"type":"sources", ...}  {"type":"delta","text":"..."}…  {"type":"done"} | {"type":"error","message"}
 */
export const POST = handle(async (req: Request) => {
  const b = await readJson(req);
  const question = str(b.question, 2000).trim();
  if (!question) throw new BadRequest("Ask a question");
  const history = (Array.isArray(b.history) ? b.history : [])
    .slice(-6)
    .map((m: { role?: unknown; content?: unknown }) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: str(m.content, 4000),
    })) as ChatMessage[];

  // Use the recent conversation to make follow-ups ("and last month?") searchable.
  const searchText = [...history.filter((m) => m.role === "user").slice(-2).map((m) => m.content), question].join(" ");
  const [{ sources, semantic, warning }, facts] = await Promise.all([retrieve(searchText), lifeFacts()]);

  const context =
    `LIFE FACTS:\n${facts}\n\nSOURCES:\n` +
    (sources.length
      ? sources.map((s) => `[${s.ref}] (${s.kind}, ${s.date}) ${s.text}`).join("\n\n")
      : "(no matching notes or pages)");

  const messages: ChatMessage[] = [
    { role: "system", content: `${SYSTEM}\n\n${context}` },
    ...history,
    { role: "user", content: question },
  ];

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(enc.encode(JSON.stringify(obj) + "\n"));
      send({
        type: "sources",
        semantic,
        warning,
        sources: sources.map(({ text: _t, ...s }) => s),
      });
      try {
        for await (const text of chatStream(messages, req.signal)) send({ type: "delta", text });
        send({ type: "done" });
      } catch (err) {
        send({ type: "error", message: (err as Error).message });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
});
