import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./styles.css";
import "./chrome.css";
import { examples } from "../examples";
import { savedReviews } from "../saved-reviews";
import { reviewLabel } from "./review-label";
import { SiteHeader } from "./site-header";

export const metadata: Metadata = {
  title: "TraceVerdict",
  description: "Inspect an agent's final answer against its recorded evidence.",
};

export const viewport: Viewport = { themeColor: "#172036" };

const routes = { kubernetes: "/", berkeley: "/berkeley" } as const;
const cases = (Object.keys(routes) as (keyof typeof routes)[]).map((key) => {
  const { name, claim } = examples[key];
  const finding = savedReviews[key].response.findings.find(({ itemId }) => itemId === claim.itemId);
  const { text, tone } = reviewLabel(finding);
  return { href: routes[key], name, verdict: text, tone };
});

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SiteHeader cases={cases} />
        {children}
      </body>
    </html>
  );
}
