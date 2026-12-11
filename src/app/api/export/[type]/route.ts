import { toCsv } from "@/lib/csv";
import { REPORT_TYPES, defaultRange, runReport } from "@/lib/reports";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(req: Request, ctx: { params: Promise<{ type: string }> }) {
  const { type } = await ctx.params;
  if (!REPORT_TYPES.some((r) => r.id === type)) return new Response("Unknown report", { status: 404 });
  const st = await getSettings();
  const url = new URL(req.url);
  const def = defaultRange(st);
  const from = DATE.test(url.searchParams.get("from") ?? "") ? url.searchParams.get("from")! : def.from;
  const to = DATE.test(url.searchParams.get("to") ?? "") ? url.searchParams.get("to")! : def.to;
  const report = await runReport(type, { from, to, group: url.searchParams.get("group") ?? undefined }, st);
  const body = toCsv(report.columns, report.rows);
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="stockwise-${type}-${from}_${to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
