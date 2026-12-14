export function ok(data: unknown, status = 200) {
  return Response.json(data, { status });
}

export function fail(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

/** Wrap a route handler so thrown errors become JSON instead of a blank 500. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (err) {
      if (err instanceof BadRequest) return fail(err.message, 400);
      console.error(err);
      const message = err instanceof Error ? err.message : "Something went wrong";
      return fail(message, 500);
    }
  };
}

export class BadRequest extends Error {}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    if (body && typeof body === "object") return body as Record<string, unknown>;
  } catch {}
  throw new BadRequest("Invalid JSON body");
}

export function str(v: unknown, max = 20000): string {
  return typeof v === "string" ? v.slice(0, max) : "";
}

export function isDate(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
}

export function isMonth(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
}

export function idParam(raw: string) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new BadRequest("Invalid id");
  return id;
}

/** "2026-12" -> ["2026-12-01", "2027-01-01"] */
export function monthRange(month: string): [string, string] {
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return [`${month}-01`, `${next}-01`];
}
