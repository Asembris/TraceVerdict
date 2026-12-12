# TraceVerdict CI

[TraceVerdict CI](../.github/workflows/ci.yml) runs on pushes, pull requests and manual dispatch. A newer run cancels older work for the same ref or PR. Use **CI gate** as the required status check. It lists all seven parallel jobs and passes only when all seven succeed. Skipped and cancelled jobs also block the gate.

| Job | What it checks |
| --- | --- |
| Lint | Oxlint checks React hooks, Next.js and TypeScript. Warnings fail. |
| Type check | Next generates route types before TypeScript checks the app, API and tests. |
| Unit tests and coverage | Node runs the offline suite and reports V8 line, branch and function coverage for loaded modules excluding tests. Coverage is descriptive and does not measure browser code. |
| Offline evidence and evaluation | Replays the two saved reviews, all three catalog receipts and the four M4 runs against committed records. |
| Production build, E2E and accessibility | Two Playwright workers share one Next production build. Chromium exercises both cases, motion, navigation and mocked review outcomes. Keyboard tests and axe scan the verdict, evidence and expanded diff on desktop Kubernetes and mobile Berkeley. |
| Dependency audit | npm audits the lockfile including dev dependencies. High or critical advisories and audit errors fail. |
| Secret scan | Checksum-verified Gitleaks scans the full fetched history with redaction. |

## Reproduce locally

Use Node.js 24.11+ and npm from the repository root. No credentials are needed.

```sh
npm ci
npm run lint
npm run typecheck
npm run test:coverage
npm run verify:evidence
npm audit --audit-level=high
npm run build
npx playwright install --only-shell chromium
npm run test:browser
```

For just the accessibility checks run `npm run test:browser -- accessibility.spec.ts` after building. The axe scans use WCAG 2.0–2.2 A/AA tags. Manual keyboard and screen reader review still matters. With Gitleaks 8.30.1 installed, use `gitleaks git . --log-opts=--all --redact --no-banner --verbose` in a full clone.

## Reading a failure

- Start with the gate summary, then the failed job. Unit, evidence and audit failures retain logs for seven days. Production failures retain available build logs and the Playwright HTML report with screenshots, traces and axe violation details. Download and extract the artifact, then run `npx playwright show-report <report-directory>`.
- The [original receipt](../examples/library-catalog/receipt.json) intentionally records an unverifiable finding. Both structured replays must verify five distinct fields on that same trace. The [M4 report](../evaluation/m4/report.md) must agree with the frozen scorer on every score row, timings and spend. The check also compares source snapshots and highlighted verdicts. Investigate drift before changing evidence. No check regenerates a run or adjudicates the human labels.

## Boundaries

Actions are pinned by commit. Jobs have read-only repository access, checkout discards credentials and the gate has no permissions. The install jobs cache npm downloads and the browser job caches Chromium by lockfile. Unit and evidence jobs need no install. They disable global `fetch` before loading the clients. Playwright blocks external and unmocked API requests. CI uses no project secrets, paid calls, Vercel deployment commands or public review quota.
