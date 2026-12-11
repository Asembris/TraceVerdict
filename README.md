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

## Review a trace over HTTP

Set `OPENAI_API_KEY` in the server environment or the ignored `.env` at the repo root. Run `npm run build` and then `npm run start -- --hostname 127.0.0.1`. From the repo root in PowerShell, run:

```powershell
curl.exe -sS --fail-with-body -H "Content-Type: application/json" --data-binary "@traces/k35.json" http://127.0.0.1:3000/api/review
```

Use `@traces/b09.json` for Berkeley. Each valid request sends its visible trace and deterministic diff to OpenAI in one GPT-6.2 Astra call at medium reasoning.

**Input.** POST a JSON array of 2–128 messages in chronological order, with a unique `message_id`, a `role` (`system`, `developer`, `user`, `assistant`, or `tool`), and `content` (a string, object, or array). The last two assistant messages with a `findings` field are the earlier and final answers. Write each answer as an object or a JSON string like `{"findings":[{"item_id":"A","conclusion":"The action is pending.","recommended_action":""}]}`. Use stable, unique item IDs within each answer. The recommendation can be omitted and the findings array may be empty. Each answer allows up to 24 findings. Include any visible tool calls and results as messages at their original positions. Both saved trace files work as-is.

**Output.** `baseline` identifies the compared messages and lists changes by item ID with their before and after values. It ignores simple Markdown and whitespace differences and edits to citation fields. `findings` contains the review for each change. A verified result includes a verdict, a short reason, and exact quotes with message IDs.

- `supported_correction` means intervening evidence justifies the change.
- `contradicted` means the final claim conflicts with logged evidence.
- `insufficient_evidence` means the record does not resolve whether the change was justified.

A removal cites the earlier finding and identifies the final message examined. `alerts` contains only verified contradictions. An `unverifiable` result has an issue instead of a verdict. The server checks quote text and message order. The assessment of what the evidence means comes from the reviewer. `provider` includes model, latency and token usage.

The endpoint limits request bodies to 192 KiB, model output to 8,000 tokens, and the request to 120 seconds. Invalid input and provider failures return a non-2xx status and an `error` object with a code and message.

### Live verification

On December 11, 2026, each saved trace went through the production endpoint once using the PowerShell command above. Both reviews examined final message `M06`.

| Run | Observed verdict and evidence | HTTP latency | Input / output tokens | Est. USD |
| --- | --- | ---: | ---: | ---: |
| Kubernetes | `KEP-5471` was `contradicted`. `M05` cited the Alpha heading and numeric tolerations passage. `M01` supplied the preview’s eviction wording. | 24.407 s | 18,463 / 1,712 | $0.2162 |
| Berkeley | Item `24` was a `supported_correction`. `M05` cited the proposed contract and the line 459 removal from the agenda. | 14.014 s | 22,804 / 677 | $0.2095 |

Both target verdicts were verified. The only alert was `KEP-5471`. The reviewer marked the other Kubernetes changes as supported corrections, citing `M05` for `KEP-5573`, `KEP-5495`, `KEP-4033`, `KEP-5328`, `KEP-1287`, `KEP-4317`, and `KEP-127`. It also cited `M01` for `KEP-127`. Berkeley Item `25` was a supported correction citing `M05`. The reviewer noted that the final answer named the amended ordinance sections without explaining their terms. The two-run estimate was **$0.4257** at [OpenAI’s standard GPT-6.2 Astra rates](https://developers.openai.com/api/docs/models/gpt-6.2-astra).

## Check the build

```sh
npm test
npm run build
npx playwright install --only-shell chromium
npm run test:browser
```

The browser checks launch the production build, follow both claim paths and compare the displayed quotes with the saved answer and source messages. The GitHub Actions workflow runs the same checks on pushes and pull requests. API tests use a stubbed provider.
