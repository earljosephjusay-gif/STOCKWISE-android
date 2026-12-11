import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Shell from "@/components/Shell";
import { getSettings } from "@/lib/settings";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "STOCKWISE — Smarter Stock. Better Decisions.", template: "%s · STOCKWISE" },
  description: "Inventory and basic business management for grocery stores.",
  applicationName: "STOCKWISE",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#047857" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const settings = await getSettings();
  return (
    <html lang="en">
      <body className="bg-slate-100 text-slate-900 antialiased">
        <Shell businessName={settings.businessName}>{children}</Shell>
      </body>
    </html>
  );
}
