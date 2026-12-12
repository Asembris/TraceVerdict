import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./styles.css";

export const metadata: Metadata = {
  title: "TraceVerdict",
  description: "Inspect an agent's final answer against its recorded evidence.",
};

export const viewport: Viewport = { themeColor: "#172036" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
