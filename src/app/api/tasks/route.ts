import { handle, ok, readJson } from "@/lib/http";
import { createTask, listTasks } from "@/lib/tasks";

export const GET = handle(async (req: Request) => {
  const project = Number(new URL(req.url).searchParams.get("project"));
  return ok(await listTasks(project > 0 ? project : undefined));
});

export const POST = handle(async (req: Request) => ok(await createTask(await readJson(req)), 201));
