import { ok, route } from "@/lib/http";
import { endSession } from "@/lib/session";

export const POST = route(async () => {
  await endSession("student");
  return ok();
});
