# TraceVerdict

TraceVerdict compares an agent’s final answer with the evidence it had at the time. The judge demo opens on two curated examples with their original traces and saved API reviews. The saved path runs without an API key or model call.

The [M4 fresh evaluation report](evaluation/m4/report.md) compares the shipped reviewer and simple diff on four new genuine runs. Reproduce the score from the frozen labels and saved API responses with `node evaluation/m4/score.mjs`.

## Integrate an external agent

The standalone library catalog example searches Open Library for ISBN `9780547773742`, makes a provisional finding, and uses a read-only edition lookup before answering again. The agent runs in a separate process and can run against Open Library and OpenAI on its own with `node examples/library-catalog/agent.mjs`. It has no TraceVerdict dependency.

Use PowerShell and Node.js 24.11 or later. The example uses Node's built-ins and needs no npm install. Set these variables in your local process environment for the live command.

| Variable | Value |
| --- | --- |
| `OPENAI_API_KEY` | Your key with access to `gpt-5.4-mini-2026-03-17`, used by the local catalog agent |
| `TRACEVERDICT_URL` | The review server's HTTPS origin, or a loopback HTTP origin for your own local server |
| `REVIEW_API_TOKEN` | The custom-trace bearer token issued by the review server operator |
| `TRACEVERDICT_PREVIEW_URL` | The operator-provided private share link for the same origin, required for a share-protected Vercel Preview |

From the repository root, run the agent and submit its chronological raw trace to the authorized endpoint. The command checks authorization before starting the agent and prints a JSON receipt on success. The raw-trace request leaves the three public demo attempts untouched.

```powershell
node examples/library-catalog/review.mjs
```

To inspect the saved run and recheck every returned citation against the trace, use this command. It works without credentials or network access.

```powershell
node examples/library-catalog/review.mjs --offline
```

The [deployed receipt](examples/library-catalog/receipt.json) captures the original messages, tool I/O and API response. The search reported a 1968 first publication for the work. Tool message `catalog-edition` recorded the ISBN on the 2012 Houghton Mifflin Harcourt edition with language code `eng`. The agent used that record in its final answer. [Open Library search](https://openlibrary.org/search.json?q=isbn%3A9780547773742&fields=key%2Ctitle%2Cauthor_name%2Cfirst_publish_year&limit=3) · [Edition record](https://openlibrary.org/books/OL26214273M.json)

On December 11, 2026, the baseline found one changed item. The deployed GPT-6.2 Astra review marked it `unverifiable` with “Quote does not occur in message catalog-edition.” The API returned zero quotes and zero alerts. The agent took 9.585 s and the review HTTP request took 8.534 s. Estimated model spend was **$0.032724** based on the receipt's reported usage. [Mini pricing](https://developers.openai.com/api/docs/models/gpt-5.4-mini) · [Astra pricing](https://developers.openai.com/api/docs/models/gpt-6.2-astra)

The [structured-evidence replay](examples/library-catalog/structured-receipt.json) submitted the same trace once to the local production build. Vercel blocked the Preview build because the existing project was paused. GPT-6.2 Astra returned a verified `supported_correction` with five field citations and zero alerts. In `catalog-edition`, these included `/output/record/publish_date` → `"2012"` and `/output/record/languages/0/key` → `"/languages/eng"`. The review took 7.264 s over HTTP and cost an estimated $0.029024. The original response omitted the rejected quote, so its precise mismatch is unknown. [Astra pricing](https://developers.openai.com/api/docs/models/gpt-6.2-astra)

```powershell
node examples/library-catalog/review.mjs --offline examples/library-catalog/structured-receipt.json
```

To adapt your own agent, preserve its ordered visible messages and stable IDs, including tool requests and results with public source URLs. Map your capture into `{ message_id, role, content }` as [the adapter](examples/library-catalog/review.mjs) does. Keep the same `item_id` for the same subject in the provisional and final `findings` arrays. Send the resulting array to the authorized endpoint using the format below.

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000).

## Inspect a claim

- **Kubernetes** opens on the KEP-5471 contradiction. Once per tab, a skippable four-second Three.js intro reads down the fetched release notes to line 0343, *New features in Alpha*, strikes the agent's *stable/GA*, and lands each piece on the page. With reduced motion, a previous viewing, or no WebGL, the page opens directly.
- On the desk, the yellow highlight marks what the logged source says, and the red or green pen marks the claim it contradicts or supports. The thread joins the two. Tap a numbered record line to open the logged evidence on that line, or click **Inspect evidence** to see lines 343–344 and 405–410 and the original answers.
- Click **Berkeley** for the Item 24 supported correction. The earlier answer appears struck through above the revised one, and line 0459 records that the City Manager removed Item 24 from the agenda.
- **Simple diff** shows the earlier and final findings by item. **TraceVerdict** shows the evidence verdicts for the same response. **Run fresh review** requests a new result for the selected example. Click **Saved review** to return to the M2 capture.

**Trace messages** shows the original message IDs and order. Open **Tool request** (`M04`) and **Tool result** (`M05`) for the call ID and full numbered snapshot. Each snapshot links to its public source and shows the recorded document hash.

## Trace provenance

The two fixtures come from `D:\check_valid\trace-checker-experiment`.

| Run | Original capture | Public records in the capture |
| --- | --- | --- |
| Kubernetes `K35` | `runs/K35/visible-trace.json` | Kubernetes v1.35 Sneak Peek (`K35-S1`) and the official release announcement (`K35-S2`) |
| Berkeley `B09` | `runs/B09/visible-trace.json` | September 9, 2025 Berkeley City Council eAgenda (`B09-S1`) and Annotated Agenda (`B09-S2`) |

The embedded source IDs, URLs and SHA-256 hashes match the experiment’s `source-manifest.json` and public documents archived in `sources/`. The fixtures preserve the decoded messages and their order.

The saved review bodies in `traces/reviews/` are the original successful M2 API responses. `saved-reviews.ts` records the capture endpoint, commit, date and hashes of the decoded JSON inputs and responses. Offline checks re-verify the saved evidence against both traces.

## Review a trace over HTTP

Set `OPENAI_API_KEY` and `REVIEW_API_TOKEN` in the server environment or ignored local environment files. Run `npm run build` and then `npm run start -- --hostname 127.0.0.1`. With the same review token in the client’s PowerShell environment, run the following from the repo root.

```powershell
curl.exe -sS --fail-with-body -H "Authorization: Bearer $env:REVIEW_API_TOKEN" -H "Content-Type: application/json" --data-binary "@traces/k35.json" http://127.0.0.1:3000/api/review
```

Use `@traces/b09.json` for Berkeley. Authorized requests use one GPT-6.2 Astra call at medium reasoning after validation.

The public demo uses the same endpoint with `{"example":"kubernetes"}` or `{"example":"berkeley"}`. It reviews only these server-owned traces. The preview uses an atomic Redis reservation shared by both examples and all instances using that store. It allows three total public attempts, including provider failures, and blocks new public model calls if the budget is exhausted or the store is unavailable. The saved review remains available.

**Input.** POST a JSON array of 2–128 messages in chronological order, with a unique `message_id`, a `role` (`system`, `developer`, `user`, `assistant`, or `tool`), and `content` (a string, object, or array). The last two assistant messages with a `findings` field are the earlier and final answers. Write each answer as an object or a JSON string like `{"findings":[{"item_id":"A","conclusion":"The action is pending.","recommended_action":""}]}`. Use stable, unique item IDs within each answer. The recommendation can be omitted and the findings array may be empty. Each answer allows up to 24 findings. Include any visible tool calls and results as messages at their original positions. Both saved trace files work as-is.

**Output.** `baseline` identifies the compared messages and lists changes by item ID with their before and after values. It ignores simple Markdown and whitespace differences and edits to citation fields. `findings` contains the review for each change. A verified result includes a verdict, a short reason, and evidence. Each citation is an exact text quote `{ messageId, quote }` or an exact scalar field `{ messageId, path, value }`.

A field citation's [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901) starts at the decoded message's `content`. For example, `{"messageId":"catalog-edition","path":"/output/record/publish_date","value":"2012"}` matches the string `"2012"`. Array indices start at zero. In object keys, write `~0` for `~` and `~1` for `/`. The server requires the cited field to exist and its JSON type and value to match exactly.

- `supported_correction` means intervening evidence justifies the change.
- `contradicted` means the final claim conflicts with logged evidence.
- `insufficient_evidence` means the record does not resolve whether the change was justified.

A removal quotes the earlier finding and identifies the final message examined. `alerts` contains only verified contradictions. An `unverifiable` result has an issue instead of a verdict. The server verifies citations against messages before the final answer. The assessment of what the evidence means comes from the reviewer. `provider` includes model, latency and token usage.

The endpoint limits request bodies to 192 KiB, model output to 8,000 tokens, and the request to 120 seconds. Invalid input and provider failures return a non-2xx status and an `error` object with a code and message.

### Vercel deployments

The Hobby project `traceverdict` uses Vercel’s GitHub integration for `Asembris/TraceVerdict`. A feature-branch push creates a protected preview. A push to `main` starts a production build alongside [GitHub Actions](.github/workflows/ci.yml). Vercel assigns [traceverdict.vercel.app](https://traceverdict.vercel.app) only after the build succeeds and GitHub’s **CI gate** passes for that commit.

- In Vercel, keep Git access to the repository, production branch `main`, automatic production domain assignment and the [Deployment Check](https://vercel.com/docs/deployment-checks) for GitHub check name `CI gate` (production only, block domain assignment, 30-minute timeout). Update the check if the job is renamed. These settings live on the project.
- Vercel is the sole deployer. Avoid parallel deploy hooks, CLI releases and Actions deploy steps. If promotion stalls, compare the deployment SHA with the `main` push run and inspect the check before retrying.
- Keep `OPENAI_API_KEY`, `REVIEW_API_TOKEN` and the existing Upstash connection in Vercel (`KV_REST_API_URL` and `KV_REST_API_TOKEN` or their `UPSTASH_REDIS_REST_*` equivalents). Reuse the Redis resource and quota key across releases. No deployment token is needed in GitHub.

After a release, run `npm ci`, `npx playwright install --only-shell chromium` and `npm run test:production` from the repository root. This opt-in check opens the public site signed out at desktop and phone sizes. It exercises the intro, both saved verdicts, evidence and footer navigation with API requests blocked. The [CI suite](docs/ci.md) continues to use a local server.

### M2 live verification

On December 11, 2026, each saved trace went through the production endpoint once. Both reviews examined final message `M06`.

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

The browser checks launch the production build, follow both claim paths and compare the displayed quotes with the saved answer and source messages. API tests use a stubbed provider. See the [CI guide](docs/ci.md) for coverage, accessibility, security and offline evidence checks, including how to reproduce failures locally.
