import { q } from "@/lib/db";
import { ok, route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { newRecoveryCode, recoveryLookup } from "@/lib/teachers";
import { audit } from "@/lib/audit";

/** 복구 코드 재발급. 이전 코드는 즉시 무효. 새 코드는 이 응답에서 한 번만 보여 준다. */
export const POST = route(async () => {
  const t = await requireTeacher();
  const code = newRecoveryCode();
  await q(`UPDATE teachers SET recovery_lookup = $2 WHERE id = $1`, [t.id, recoveryLookup(code)]);
  await audit(t, "teacher.recovery.reissue", null);
  return ok({ recoveryCode: code });
});
