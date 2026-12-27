import type { Metadata } from "next";
import type { ReactNode } from "react";

import { DevRenderPicker } from "@/components/debug/dev-render-picker";
import { AppShell } from "@/components/layout/app-shell";
import { AtlasNav } from "@/components/layout/atlas-nav";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "Render Atlas",
  description: "Full-page screenshots of every route",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* Données du rapport, écrites à côté des pages par la CLI (file:// interdit fetch). */}
        <script src="atlas-data.js" />
      </head>
      <body>
        <AppShell header={<AtlasNav />}>{children}</AppShell>
        <DevRenderPicker />
      </body>
    </html>
  );
}
