import { exportBackup } from "@/lib/backup";
import { ensureSeed } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeed();
  const file = await exportBackup();
  const stamp = file.exportedAt.slice(0, 19).replace(/[:T]/g, "-");
  return new Response(JSON.stringify(file), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="stockwise-backup-${stamp}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
