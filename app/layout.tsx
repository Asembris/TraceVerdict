import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/manrope";
import "@fontsource-variable/source-serif-4";
import "./styles.css";

export const metadata: Metadata = {
  title: "TraceVerdict",
  description: "Inspect an agent's final answer against its recorded evidence.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
