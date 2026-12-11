import { revalidatePath } from "next/cache";
import { restoreBackup } from "@/lib/backup";
import { AppError } from "@/lib/errors";

export const dynamic = "force-dynamic";

const MAX_BYTES = 100 * 1024 * 1024;

export async function POST(req: Request) {
  try {
    const len = Number(req.headers.get("content-length") ?? 0);
    if (len > MAX_BYTES) throw new AppError("Backup file is too large");
    let body: { confirm?: unknown; backup?: unknown };
    try {
      body = await req.json();
    } catch {
      throw new AppError("The file is not valid JSON, so it cannot be a STOCKWISE backup");
    }
    if (body?.confirm !== "RESTORE") throw new AppError("Restoring must be confirmed explicitly");
    const result = await restoreBackup(body.backup);
    revalidatePath("/", "layout");
    return Response.json({ ok: true, counts: result.counts });
  } catch (e) {
    if (e instanceof AppError) return Response.json({ ok: false, error: e.message }, { status: 400 });
    console.error("Restore failed", (e as Error)?.name);
    return Response.json({ ok: false, error: "Restore failed. Your existing data was not changed." }, { status: 500 });
  }
}
