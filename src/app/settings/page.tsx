"use client";

import { useLocalData } from "@/components/useLocalData";
import { BackupRestore, CategoryManager, SettingsForm, UnitManager } from "@/components/SettingsClients";
import { Card, PageHeader, btnGhost } from "@/components/ui";
import { SCHEMA_VERSION } from "@/db/schema";
import { REPORT_TYPES } from "@/lib/reports";
import { appCounts, listCategories, listPackagingUnits } from "@/lib/queries";
import { getSettings } from "@/lib/settings";

export default function SettingsPage() {
  const { data, error } = useLocalData(async () => {
    const [st, cats, packaging, counts] = await Promise.all([getSettings(), listCategories(), listPackagingUnits(), appCounts()]);
    return { st, cats, packaging, counts };
  }, "settings");
  if (!data) return error ? <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p> : <p className="py-8 text-center text-sm text-slate-500">Loading settings…</p>;
  const { st, cats, packaging, counts } = data;

  return (
    <>
      <PageHeader title="Settings & data" subtitle="Business details, categories, units, backups and exports." />
      <div className="space-y-5">
        <Card title="Business">
          <SettingsForm s={st} />
        </Card>
        <Card title="Product categories">
          <CategoryManager categories={cats} />
        </Card>
        <Card title="Measurement units">
          <UnitManager packaging={packaging} />
        </Card>
        <Card title="Backup & restore">
          <BackupRestore />
        </Card>
        <Card title="Export reports (CSV)">
          <p className="mb-3 text-sm text-slate-600">CSV files open in Excel or Google Sheets. They are reports, not backups. Cells that could be read as spreadsheet formulas are neutralised.</p>
          <div className="flex flex-wrap gap-2">
            {REPORT_TYPES.map((r) => (
              <a key={r.id} href={`/api/export/${r.id}`} className={btnGhost}>
                {r.label}
              </a>
            ))}
          </div>
        </Card>
        <Card title="About STOCKWISE">
          <dl className="grid gap-x-6 gap-y-1 text-sm text-slate-700 sm:grid-cols-2">
            <dt className="font-medium">Application</dt>
            <dd>STOCKWISE — Smarter Stock. Better Decisions.</dd>
            <dt className="font-medium">Data schema version</dt>
            <dd>{SCHEMA_VERSION}</dd>
            <dt className="font-medium">Records stored</dt>
            <dd>
              {counts.products} products · {counts.sales} sales · {counts.purchases} purchases · {counts.expenses} expenses · {counts.movements} stock movements · {counts.batches} batches · {counts.waste} waste records
            </dd>
            <dt className="font-medium">Costing method</dt>
            <dd>Weighted average cost (expiry rotation uses FEFO separately)</dd>
            <dt className="font-medium">Storage</dt>
            <dd>All data is kept in your own PostgreSQL database. Nothing is sent to external services; no analytics or trackers.</dd>
          </dl>
          <p className="mt-3 text-xs text-slate-500">
            Financial figures are estimates from the records entered here. STOCKWISE is not a certified accounting or tax system. There are no staff accounts: anyone who can open this application can use every function, so
            keep access to the device or server private.
          </p>
        </Card>
      </div>
    </>
  );
}
