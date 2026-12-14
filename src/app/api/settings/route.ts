import { getSettings, saveSettings } from "@/lib/queries";
import { handle, ok, readJson } from "@/lib/http";

export const GET = handle(async () => ok(await getSettings()));
export const PUT = handle(async (req: Request) => ok(await saveSettings(await readJson(req))));
