import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Shell from "@/components/Shell";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "STOCKWISE — Smarter Stock. Better Decisions.", template: "%s · STOCKWISE" },
  description: "Inventory and basic business management for grocery stores.",
  applicationName: "STOCKWISE",
  icons: { icon: "/stockwise-icon.svg" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#10285F" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-slate-100 text-slate-900 antialiased">
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
