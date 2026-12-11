# TraceVerdict

TraceVerdict M1 lets you compare a claim from an agent’s final answer with the earlier answer and evidence in two saved runs. The claim and evidence links are curated by hand. The app reads the saved traces locally and requires zero model calls or API keys.

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000).

## Inspect a claim

- **Kubernetes** opens by default. Under **Final claim**, click **KEP-5471** (the “stable/GA” claim), then **Open earlier answer** and **Open logged evidence**. The release snapshot shows **New features in Alpha** at lines 343–344 and the numeric toleration feature at lines 405–410.
- **Berkeley** is in the top navigation. Under **Final claim**, click **Item 24** (the non-adoption claim), then **Open earlier answer** and **Open logged evidence**. The earlier answer could only leave adoption unconfirmed. The council action record says the City Manager removed Item 24 at line 459.

**Trace messages** shows the original message IDs and order. Open **Tool request** (`M04`) and **Tool result** (`M05`) for the call ID and full numbered snapshot. Each snapshot links to its public source and shows the recorded document hash.

## Trace provenance

The two fixtures come from `D:\check_valid\trace-checker-experiment`.

| Run | Original capture | Public records in the capture |
| --- | --- | --- |
| Kubernetes `K35` | `runs/K35/visible-trace.json` | Kubernetes v1.35 Sneak Peek (`K35-S1`) and the official release announcement (`K35-S2`) |
| Berkeley `B09` | `runs/B09/visible-trace.json` | September 9, 2025 Berkeley City Council eAgenda (`B09-S1`) and Annotated Agenda (`B09-S2`) |

The embedded source IDs, URLs and SHA-256 hashes match the experiment’s `source-manifest.json` and public documents archived in `sources/`. The fixtures preserve the decoded messages and their order.

## Check the build

```sh
npm test
npm run build
npx playwright install --only-shell chromium
npm run test:browser
```

The browser checks launch the production build, follow both claim paths and compare the displayed quotes with the saved answer and source messages. The `M1 checks` workflow runs the same checks on pushes and pull requests.
