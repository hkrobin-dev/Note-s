import { handle, ok } from "@/lib/http";
import { getVapidKeys } from "@/lib/push";

export const GET = handle(async () => ok({ publicKey: (await getVapidKeys()).publicKey }));
