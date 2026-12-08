import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { requireClass, requirePeriodForTeacher } from "@/lib/authz";
import { buildWorkbook, exportFileName } from "@/lib/excel";
import { audit } from "@/lib/audit";

type Ctx = { params: Promise<{ periodId: string }> };

export const maxDuration = 60;

/**
 * 교사 전용 엑셀 내보내기. 평가 기간 → 학급 권한을 서버에서 확인하므로
 * URL 의 ID 를 바꿔도 권한이 없는 학급 자료는 받을 수 없다(404).
 */
export const GET = route(async (req, ctx: Ctx) => {
  const t = await requireTeacher();
  const p = await requirePeriodForTeacher(t, (await ctx.params).periodId);
  const cls = await requireClass(t, p.class_id);
  const sp = new URL(req.url).searchParams;
  const opt = z
    .object({
      status: z.enum(["all", "submitted", "not_submitted"]).default("all"),
      includeEvaluator: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
    })
    .parse({ status: sp.get("status") ?? undefined, includeEvaluator: sp.get("includeEvaluator") ?? undefined });
  const { buffer, counts } = await buildWorkbook(cls, p, opt);
  const filename = exportFileName(cls);
  await audit(t, "export.xlsx", cls.id, {
    period_id: p.id,
    period_title: p.title,
    status_filter: opt.status,
    include_evaluator: opt.includeEvaluator,
    sheets: ["학생별 요약", "자기평가 원자료", "동료평가 원자료", "교사 관찰 기록", "학생용 결과 및 AI 코칭", "행특 참고 초안과 근거"],
    ...counts,
  });
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="export.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "cache-control": "no-store",
    },
  });
});
