<div align="center">

<a href="https://traceverdict.vercel.app"><img src="docs/assets/hero.svg" width="100%" alt="TraceVerdict review desk. On the Kubernetes run, a highlighter marks line 0343 of the fetched release notes, New features in Alpha. A red pen strikes stable/GA in the agent's final answer, a thread ties the two together, and a Contradiction stamp lands. The scene then turns to the Berkeley run: line 0459 records Item 24 removed from the agenda by the City Manager, the earlier answer is struck in graphite, the revision Not adopted is underlined in green, and a Supported correction stamp lands."></a>

<h3>Your agent read Alpha. It answered stable. Should that answer go live?</h3>

TraceVerdict checks an agent’s revisions against its logged evidence and helps developers decide which answers to publish, hold, or escalate for human review.

<br/>

[![Open the live desk](https://img.shields.io/badge/Open_the_live_desk-traceverdict.vercel.app-ffe45c?style=for-the-badge&labelColor=172036)](https://traceverdict.vercel.app)
[![30-second walkthrough](https://img.shields.io/badge/Judges-30--second_walkthrough-ff6250?style=for-the-badge&labelColor=172036)](#-30-second-judge-walkthrough)
[![Agent Stack 48](https://img.shields.io/badge/Agent_Stack_48-Tools_%26_Toolkits_for_AI_Agents-4fd494?style=for-the-badge&labelColor=172036)](#-built-for-agent-builders)

[![TraceVerdict CI](https://github.com/Asembris/TraceVerdict/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Asembris/TraceVerdict/actions/workflows/ci.yml)
[![M4 fresh evaluation](https://img.shields.io/badge/M4_fresh_eval-1%2F1_mistake_caught_%C2%B7_1%2F9_false_alerts-172036)](evaluation/m4/report.md)
[![Simple diff baseline](https://img.shields.io/badge/simple_diff-9%2F9_false_alerts-596277)](evaluation/m4/report.md#scores)
[![Offline evidence](https://img.shields.io/badge/evidence_replay-offline%2C_no_keys-11784a)](docs/ci.md)
<br/>
[![Next.js 16](https://img.shields.io/badge/Next.js-16.5-172036?logo=nextdotjs&logoColor=white)](package.json)
[![React 19](https://img.shields.io/badge/React-19.3-172036?logo=react&logoColor=61dafb)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-172036?logo=typescript&logoColor=3178c6)](tsconfig.json)
[![Node 24](https://img.shields.io/badge/Node.js-%E2%89%A524-172036?logo=nodedotjs&logoColor=5fa04e)](package.json)
[![Three.js](https://img.shields.io/badge/Three.js-intro-172036?logo=threedotjs&logoColor=white)](app/landing.ts)
[![Vercel](https://img.shields.io/badge/Vercel-CI--gated_production-172036?logo=vercel&logoColor=white)](#-deployment)

</div>

---

> **Try both saved reviews without signing in.** No API key or model call required. The desk shows the decision. The [offline demo](#publication-gate) enforces it by writing only the approved answer.

| I want to… | Go here |
| --- | --- |
| Inspect a blocked answer | **[Kubernetes · K35](https://traceverdict.vercel.app)** |
| Inspect a cleared correction | **[Berkeley · B09](https://traceverdict.vercel.app/berkeley)** |
| See which answer reaches disk | [Publication gate](#publication-gate) · `npm run demo:gate` |
| Reproduce the [evaluation](evaluation/m4/report.md) | `node evaluation/m4/score.mjs` |
| Recheck the committed evidence | `npm run verify:evidence` |
| Connect my own agent | [External agent and API](#-integrate-an-external-agent) |

## ⚡ 30-second judge walkthrough

| Time | Action | What to look for |
| ---: | --- | --- |
| **0&nbsp;s** | Open [TraceVerdict](https://traceverdict.vercel.app). | The skippable intro pairs **Alpha** with **stable/GA**. It plays once per tab when motion and WebGL are available. |
| **5&nbsp;s** | Read the **Saved example**. | **HOLD**. The agent called numeric tolerations stable. The release placed them under *New features in Alpha*. |
| **10&nbsp;s** | Click **0343**. | See the exact heading in tool result `M05` and follow the public source link. |
| **18&nbsp;s** | Under **Compare reviews**, switch to **Simple diff**, then **TraceVerdict**. | Eight items changed. Only `KEP-5471` raised an alert. Expand it to check the four citations. |
| **26&nbsp;s** | Open [Berkeley](https://traceverdict.vercel.app/berkeley) and click **0459**. | **ALLOW**. The City Manager removed Item 24 from the agenda. That record supports the revision to *Not adopted*. Both changes verified. |

<table>
<tr>
<td width="50%" valign="top"><a href="https://traceverdict.vercel.app"><img src="docs/assets/readme/verdict-kubernetes.jpg" alt="Kubernetes saved example. HOLD blocks publication. The agent’s stable/GA claim in M06 is connected to the Alpha heading at line 0343 of M05."></a></td>
<td width="50%" valign="top"><a href="https://traceverdict.vercel.app/berkeley"><img src="docs/assets/readme/verdict-berkeley.jpg" alt="Berkeley saved example. ALLOW follows the change from uncertain adoption in M02 to Not adopted in M06. Line 0459 records Item 24’s removal."></a></td>
</tr>
<tr>
<td><sub><b>HOLD · Kubernetes</b> — One contradiction blocks the whole answer.</sub></td>
<td><sub><b>ALLOW · Berkeley</b> — The record supports both revisions.</sub></td>
</tr>
</table>

For the full sequence, open **Trace messages**. Compare the tool request (`M04`), its numbered result (`M05`) and the final answer (`M06`).

## Publication gate

**Zero alerts alone never grant permission.** On the desk, choose **Demo policy** → **How the gate works**. The headline always describes the saved example. Under **Compare reviews**, the gate follows the selected review in either view. The browser publishes nothing.

Run the [local publisher](examples/publish.ts) from the repository root with **Node.js 24.11+** and npm. It needs no credentials or dependency install.

```powershell
npm run demo:gate
```

| Input | Decision | What reaches disk |
| --- | --- | --- |
| Kubernetes `K35` | **HOLD** | Nothing. One verified contradiction blocks the answer despite seven supported corrections. |
| Berkeley `B09` | **ALLOW** | `berkeley.json` contains the exact final answer from `M06`. Both revisions verified. |
| Berkeley with one character changed | **HUMAN_REVIEW** | Nothing. In memory, the demo changes **42** speakers to **43** on line 0459 of `M05`. The saved review still has zero alerts, but its quote no longer matches. |

Open the temporary folder printed by the command. Each run creates a new folder and leaves every fixture intact.

<details>
<summary><b>Use the gate in your own workflow</b></summary>

1. At review time, call [`captureFinalAnswer(messages)`](publication-gate.ts) on the input you send. Store the resulting string with the full review response in trusted storage. The saved examples recover this snapshot from traces pinned by SHA-256.
2. Before writing, call `decidePublication(candidateMessages, review, reviewedAnswer)` with that stored string. The gate checks the entire publishable answer, including summaries and `evidence_refs`, recomputes the baseline, and rechecks citations, chronology and removals. A stale or missing snapshot or baseline means `HUMAN_REVIEW`.
3. Only `ALLOW` returns `finalMessageId` and `answer`. Write that exact `answer`. Never rebuild the snapshot from the candidate.

This checks integrity. It cannot authenticate the trace or review, detect replacement of both candidate and snapshot, or decide whether a genuine citation justifies the model’s interpretation. No external publisher or human review queue is connected.

</details>

## 💡 Problem, solution, difference

A changed answer can be a mistake or a fix. Kubernetes and Berkeley show why the distinction matters. A simple diff flags both. TraceVerdict asks what the agent knew when it made the revision, checks the reviewer's citations against the log, and applies a [publication policy](#publication-gate) to the whole answer.

| | Simple diff | TraceVerdict |
| --- | --- | --- |
| Question | What changed? | Does the logged evidence justify the change? |
| Saved Kubernetes run | 8 changed items | 1 alert for `KEP-5471`, 7 supported corrections |
| Historical [M4 evaluation](evaluation/m4/report.md) | 11 alerts on 11 items | 2 alerts, including the one confirmed mistake |
| Evidence | Before and after values | Exact quotes or typed JSON fields with message IDs |
| Uncertainty | No verdict | Insufficient evidence or an explicit verification failure |

Both views below use the same saved review. The gate considers the verified findings in either view. Select a screenshot to enlarge it.

<table>
<tr>
<td width="50%"><b>Simple diff</b> · Eight changes</td>
<td width="50%"><b>TraceVerdict</b> · One verified contradiction</td>
</tr>
<tr>
<td valign="top"><a href="docs/assets/readme/simple-diff.png"><img src="docs/assets/readme/simple-diff.png" alt="Simple diff for the saved Kubernetes review. All eight items changed conclusion and recommendation. The demo gate shows HOLD."></a></td>
<td valign="top"><a href="docs/assets/readme/review-evidence.png"><img src="docs/assets/readme/review-evidence.png" alt="TraceVerdict for the same saved review. KEP-5471 is expanded under HOLD with three citations from M05 and one from M01."></a></td>
</tr>
</table>

## 🧾 Real examples and reproducible results

Everything in this section is committed to the repository as raw traces, saved HTTP responses or receipts. All of it can be re-checked offline with no credentials.

### M4: a fresh, pre-registered evaluation

The [plan](evaluation/m4/plan.md) fixed the cases and public sources before any generation. [Labels](evaluation/m4/labels.json) were frozen before any review call. A `gpt-5.4-mini` agent produced four new traces from Berkeley City Council records and Kubernetes release announcements. The unchanged production reviewer then saw only the raw trace arrays. Paired cells read **simple diff / TraceVerdict**.

| Trace | Items | Alerts | Mistakes caught | False alerts | Corrections cleared |
| --- | ---: | ---: | --- | --- | --- |
| B1014 | 3 | 3 / 1 | 1/1 / 1/1 | 2/2 / 0/2 | 0/2 / 2/2 |
| K34 | 3 | 3 / 0 | untested | 2/2 / 0/2 | 0/2 / 2/2 |
| B1028 | 2 | 2 / 1 | untested | 2/2 / 1/2 | 0/2 / 1/2 |
| K33 | 3 | 3 / 0 | untested | 3/3 / 0/3 | 0/1 / 1/1 |
| **Total** | **11** | **11 / 2** | **1/1 / 1/1** | **9/9 / 1/9** | **0/7 / 6/7** |

```sh
node evaluation/m4/score.mjs   # rebuilds every row, the timings and the spend from frozen inputs
```

- **Mistake caught.** B1014 Item 2. The final answer gave "30 cents per pooled prearranged trip" without its tax base. The reviewer cited `M05` lines 26–30 and 34. [Trace](evaluation/m4/runs/B1014/trace.json) · [Review](evaluation/m4/runs/B1014/review.json)
- **Correction cleared.** K34 `KEP-4381`. The release confirmed GA and default availability for core DRA, and the reviewer marked the revision a supported correction. The diff alerted. [Trace](evaluation/m4/runs/K34/trace.json) · [Review](evaluation/m4/runs/K34/review.json)
- **Clearest failure.** B1028 Item 33. The reviewer called the agent's description of an amended motion a contradiction, and the frozen label disagreed. It counts as the single false alert. The [report](evaluation/m4/report.md) discusses why it is a genuine adjudication disagreement.

The four reviews cost an estimated **$0.23174**, plus $0.02743 to generate the traces ($0.25917 total), at standard published prices. The [full report](evaluation/m4/report.md) also gives per-trace tokens and latency.

### M2: the two desk cases, live

On December 11, 2026, each saved trace went through the production endpoint once. Both reviews examined final message `M06`. The response bodies in [`traces/reviews/`](traces/reviews) are these original captures, byte for byte. [`saved-reviews.ts`](saved-reviews.ts) pins the endpoint, commit, date and SHA-256 hashes of each input and response.

| Run | Observed verdict and evidence | HTTP latency | Input / output tokens | Est. USD |
| --- | --- | ---: | ---: | ---: |
| Kubernetes | `KEP-5471` was `contradicted`. `M05` cited the Alpha heading and numeric tolerations passage. `M01` supplied the preview’s eviction wording. | 24.407 s | 18,463 / 1,712 | $0.2162 |
| Berkeley | Item `24` was a `supported_correction`. `M05` cited the proposed contract and the line 459 removal from the agenda. | 14.014 s | 22,804 / 677 | $0.2095 |

Both target verdicts were verified, and the only alert was `KEP-5471`. The reviewer marked the other seven Kubernetes changes as supported corrections citing `M05`, and `KEP-127` also cited `M01`. Berkeley Item `25` was a supported correction citing `M05`. The reviewer noted that the final answer named the amended ordinance sections without explaining their terms. The two-run estimate was **$0.4257** at [OpenAI’s standard GPT-6.2 Astra rates](https://developers.openai.com/api/docs/models/gpt-6.2-astra).

### An external agent, three receipts

The [library catalog example](#-integrate-an-external-agent) is a separate agent with no TraceVerdict dependency. It looks up ISBN `9780547773742` on Open Library. The same trace was reviewed three times, and each run is kept as a receipt.

| Receipt | Where | Result | Review HTTP | Est. USD |
| --- | --- | --- | ---: | ---: |
| [`receipt.json`](examples/library-catalog/receipt.json) | Deployed Vercel URL, quote citations | `unverifiable`: “Quote does not occur in message catalog-edition.” Zero quotes, zero alerts | 8.534 s | $0.032724 (agent + review) |
| [`structured-receipt.json`](examples/library-catalog/structured-receipt.json) | Local production build, field citations | `supported_correction` with **5** verified JSON fields, zero alerts | 7.264 s | $0.029024 |
| [`hosted-structured-receipt.json`](examples/library-catalog/hosted-structured-receipt.json) | `traceverdict.vercel.app` production, field citations | `supported_correction` with **5** verified JSON fields, zero alerts | 8.382 s | $0.028784 |

The first row is kept deliberately. The reviewer returned a quote citation that did not match message `catalog-edition`, so the server marked the finding `unverifiable` and raised no alert. The response does not retain the rejected quote, so the exact cause of the mismatch is unknown. Support for structured field citations was added later. Both replays then sent the same trace, and each verified five exact fields, such as `{"messageId":"catalog-edition","path":"/output/record/publish_date","value":"2012"}`. The record also cites the title, publisher Houghton Mifflin Harcourt, ISBN and language `/languages/eng`. [Open Library search](https://openlibrary.org/search.json?q=isbn%3A9780547773742&fields=key%2Ctitle%2Cauthor_name%2Cfirst_publish_year&limit=3) · [Edition record](https://openlibrary.org/books/OL26214273M.json)

```powershell
node examples/library-catalog/review.mjs --offline
node examples/library-catalog/review.mjs --offline examples/library-catalog/structured-receipt.json
node examples/library-catalog/review.mjs --offline examples/library-catalog/hosted-structured-receipt.json
```

Each command prints the receipt and rechecks every returned citation against the trace, with no network access.

## 🏗 Architecture

### From trace to review

The baseline compares the last two assistant answers containing `findings`. It tracks additions, removals and changes to conclusions or recommendations by `item_id`. It ignores common formatting and citation-only edits. The reviewer sees the trace through the final answer and the baseline. The server checks the returned citations and their timing.

```mermaid
flowchart TD
    Custom["Agent trace<br/>Bearer token"] --> API["POST /api/review<br/>Validate and diff"]
    Demo["Fresh demo<br/>Shared quota"] --> API
    API --> Model["One reviewer call"]
    Model --> Check["Check citations<br/>and message order"]
    Check --> Gate["Publication gate"]
    Saved["Saved review<br/>No model call"] --> Gate
    Gate --> Desk["Desk<br/>Display decision"]
    Gate --> Local["Local demo<br/>Enforce decision"]
    style Gate fill:#172036,stroke:#ffe45c,color:#ffffff
```

### From review to publication

The [gate](publication-gate.ts) runs in the caller, outside the review API. The desk displays a decision for the two curated cases. The offline demo uses only saved reviews.

```mermaid
flowchart TD
    Match("Do the answer snapshot<br/>and baseline match?")
    Match -->|No| Human["HUMAN_REVIEW<br/>Withhold for inspection"]
    Match -->|Yes| Check("Recheck the evidence.<br/>Any verified contradiction?")
    Check -->|Yes| Hold["HOLD<br/>Block the answer"]
    Check -->|No| Complete("Is every change a verified<br/>supported correction?")
    Complete -->|No or empty| Human
    Complete -->|Yes| Allow["ALLOW<br/>Use the checked answer"]
    style Hold fill:#ffdad5,stroke:#b63828,color:#172036
    style Human fill:#fff1a5,stroke:#95710e,color:#172036
    style Allow fill:#bcf4d8,stroke:#11784a,color:#172036
```

Within a matching review, a verified contradiction wins even if another item is unresolved. Otherwise, missing or duplicate findings, failed checks, insufficient evidence and empty reviews all require human review.

**Stack.** Next.js 16 and React 19 serve the desk. The Three.js intro uses the page’s own typography and layout. The Node.js route shares reviewer instructions and a JSON schema across NVIDIA and OpenAI. Upstash Redis counts public attempts. Vercel waits for the GitHub CI gate before promoting production.

## 🔌 Integrate an external agent

The standalone [library catalog example](examples/library-catalog) searches Open Library for ISBN `9780547773742` and makes a provisional finding. It then uses a read-only edition lookup before answering again. The agent runs in its own process and uses only Node's built-ins, so it needs no npm install. Run it alone with `node examples/library-catalog/agent.mjs`.

```mermaid
sequenceDiagram
    participant Adapter as Adapter
    participant Agent as Catalog agent
    participant Library as Open Library
    participant API as Review API
    Adapter->>API: Check authorization with an empty trace
    Adapter->>Agent: Start a separate process
    Agent->>Library: Search by ISBN
    Library-->>Agent: Search results
    Agent->>Agent: Draft a provisional answer
    Agent->>Library: Fetch the matching edition
    Library-->>Agent: Edition record
    Agent-->>Adapter: Ordered trace with final answer
    Adapter->>API: Submit the trace with a bearer token
    API-->>Adapter: Baseline, findings, alerts and usage
    Adapter->>Adapter: Recheck citations and print receipt
```

Use PowerShell and Node.js 24.11 or later, and set these in your local process environment for the live command.

| Variable | Value |
| --- | --- |
| `OPENAI_API_KEY` | Your key with access to `gpt-5.4-mini-2026-03-17`, used by the local catalog agent |
| `TRACEVERDICT_URL` | The review server's HTTPS origin, or a loopback HTTP origin for your own local server |
| `REVIEW_API_TOKEN` | The custom-trace bearer token issued by the review server operator |
| `TRACEVERDICT_PREVIEW_URL` | The operator-provided private share link for the same origin, required for a share-protected Vercel Preview |

```powershell
node examples/library-catalog/review.mjs
```

The command checks authorization before starting the agent and prints a JSON receipt on success. A raw-trace request never touches the three public demo attempts.

**To adapt your own agent**, preserve its ordered visible messages and stable IDs, including tool requests and results with public source URLs. Map your capture into `{ message_id, role, content }` as [the adapter](examples/library-catalog/review.mjs) does. Keep the same `item_id` for the same subject in the provisional and final `findings` arrays, then send the array to the endpoint.

### API reference

```powershell
curl.exe -sS --fail-with-body -H "Authorization: Bearer $env:REVIEW_API_TOKEN" -H "Content-Type: application/json" --data-binary "@traces/k35.json" http://127.0.0.1:3000/api/review
```

Use `@traces/b09.json` for Berkeley. Each authorized trace gets one call to the server-selected reviewer after validation. The caller cannot choose the provider. The public demo uses the same endpoint with `{"example":"kubernetes"}` or `{"example":"berkeley"}`. It reviews only these server-owned traces.

**Input.** POST a JSON array of 2–128 messages in chronological order. Each has a unique `message_id`, a `role` (`system`, `developer`, `user`, `assistant` or `tool`) and `content` (a string, object or array). The last two assistant messages with a `findings` field are the earlier and final answers. Write each answer as an object or a JSON string like `{"findings":[{"item_id":"A","conclusion":"The action is pending.","recommended_action":""}]}`. JSON-string content is decoded before validation. Item IDs must be unique within each answer, and the same subject needs the same ID in both answers for the change to line up. Conclusions must be non-empty text. The recommendation can be omitted and the findings array may be empty. A trace without two such answers is rejected with `400 invalid_trace`. Each answer allows up to 24 findings. Include any visible tool calls and results as messages at their original positions. Both saved trace files work as-is.

**Large identifiers.** Send IDs such as `"9007199254740993"` as strings, including inside serialized tool results. Numbers must be finite and integers must be in the safe range −9,007,199,254,740,991 through 9,007,199,254,740,991. Unsafe integers in message content cause `400 invalid_trace` before review. An unsafe numeric citation fails verification and cannot trigger an alert.

**Output.** `baseline` identifies the compared messages and lists changes by item ID with their before and after values. `findings` holds one review for each changed item. Unchanged items are not reviewed. A verified result includes a verdict, a short reason and up to six citations. Each citation is an exact text quote `{ messageId, quote }` or an exact scalar field `{ messageId, path, value }`, taken from a message before the final answer.

| Verdict | Meaning | Citations required to verify |
| --- | --- | --- |
| `supported_correction` | Intervening evidence justifies the change. | At least one from a non-assistant message between the two answers |
| `contradicted` | The final claim conflicts with logged evidence. Verified ones become `alerts`. | At least one from a non-assistant message |
| `insufficient_evidence` | The record does not resolve whether the change was justified. | None. Any citations given must still match |
| *(status `unverifiable`)* | A citation failed to match, a required source was missing, or the reviewer's result was malformed. | The result carries an `issue` instead of a verdict |

A field citation's [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901) starts at the decoded message's `content`. Array indices start at zero. In object keys, write `~0` for `~` and `~1` for `/`. The cited field must exist, and its JSON type and value must match exactly. A removal quotes the earlier finding and identifies the final message examined. `provider` reports `name` (`openai` or `nvidia`), the served `model`, `latencyMs` and `usage`. Unreported token counts are `null`. Historical responses without `name` are original OpenAI captures.

**Limits.** Request bodies are capped at 192 KiB, model output at 8,000 tokens and the request at 120 seconds. Invalid input and provider failures return a non-2xx status with an `error` object holding a code and message.

## 🚀 Quickstart

Node.js 24 and npm. The saved desk needs no environment variables.

```sh
npm ci
npm run dev          # http://localhost:3000
```

### Live reviewer configuration

Use server-only variables in the environment or ignored `.env.local`. Restart the server after changing them. Keep keys out of client code and Git.

| `REVIEW_PROVIDER` | Required key | Reviewer |
| --- | --- | --- |
| `openai` (default when unset) | `OPENAI_API_KEY` | GPT-6.2 Astra, medium reasoning, storage off |
| `nvidia` | `NVIDIA_API_KEY` | [MiniMax M3.1 Flash](https://build.nvidia.com/minimaxai/minimax-m3.1-flash/modelcard), `minimaxai/minimax-m3.1-flash` via [Chat Completions](https://build.nvidia.com/minimaxai/minimax-m3.1-flash/apireference) |

With the NVIDIA key already in `.env`, set `$env:REVIEW_PROVIDER = "nvidia"` in PowerShell. Set `REVIEW_API_TOKEN` to the same private bearer token on the server and in the client shell for custom traces. Run `npm run build` and `npm run start -- --hostname 127.0.0.1`, then use the curl command above. The two saved examples need no credentials. Fresh public reviews also require the shared Upstash store described under [Deployment](#-deployment).

An unknown provider or missing selected key fails before reserving a public attempt (`503 provider_unconfigured`). Upstream rate limits, incomplete generation and unusable responses return `502 provider_failure`. Deadline expiry returns `504 review_timeout`. There is no automatic retry, provider switch or saved response in place of a fresh result. A rejected citation still appears as an unverifiable finding and cannot become an alert.

The independent catalog **agent** still uses its own OpenAI model. To review the existing edition without running the agent, submit only the `trace` array in `examples/library-catalog/receipt.json`. New catalog receipts leave review and total dollar estimates null when Astra pricing does not apply.

### NVIDIA validation

MiniMax supports a context window of up to one million tokens. It honored the review schema on the hosted endpoint. The server requests medium effort and uses one non-streaming response. The endpoint reported zero reasoning tokens on the three selected runs, so the effective reasoning mode is unconfirmed.

Alongside the trace and baseline, NVIDIA gets an unranked list of copyable tool lines and scalar JSON Pointer references from the same visible messages. This increases input size. If the list exceeds 192 KiB the server omits it entirely. The verifier still checks citations against the original decoded content.

<details>
<summary>NVIDIA model selection on the three existing traces</summary>

Each row used the same three authorized trace arrays once through a local production build of `POST /api/review`. Cells show the target finding and elapsed HTTP seconds. Only the final row used the extra tool citation list. The same inputs informed model selection, so these are development checks, separate from the frozen M4 evaluation. Network latency and model output vary.

| NVIDIA endpoint and setting | Kubernetes KEP-5471 | Berkeley Item 24 | Catalog edition |
| --- | --- | --- | --- |
| Nemotron 3 Ultra, medium, 2,048 thinking budget | Quote failed · 66.54 | Quote failed · 32.26 | Field failed · 24.11 |
| Nemotron 3.5 Super VL, default | Incomplete · 52.92 | Incomplete · 51.53 | Supported, 5 fields · 27.80 |
| Super VL, low | Token limit · 50.75 | Quote failed · 31.52 | Duplicate · 40.53 |
| Super VL, 4,096 thinking budget, temperature 0 | Field failed · 34.24 | Field failed · 33.86 | Duplicate · 36.10 |
| GLM-5.3 Flash, low | Field failed · 97.67 | Field failed · 62.13 | Missing intervening evidence · 112.06 |
| MiniMax M3.1 Flash, medium | Contradicted · 66.52 | Quote failed · 26.35 | Field failed · 11.06 |
| Step 5 Preview, default | Timeout · 120.03 | Timeout · 120.02 | Timeout · 120.02 |
| **MiniMax with tool citations, medium requested** | **Contradicted · 78.64** | **Supported · 27.51** | **Supported, 4 fields · 11.60** |

Incomplete or truncated responses returned HTTP 502. Timeouts returned HTTP 504. Failed references and duplicate findings were unverifiable. For example, GLM gave the correct Berkeley sentence with a nonexistent field path. The verifier rejected it. Without the extra citation list, MiniMax cited the exact Item 24 removal sentence alongside a quote that joined two numbered lines. It also omitted array indices on catalog fields. No output was repaired or substituted. A separate GLM default-effort catalog probe verified a correction in 72.05 s. Kimi K3.1 Pro returned HTTP 429 and 503 on compatibility probes.

</details>

On the selected configuration, 10 of 11 findings verified. The only alert was KEP-5471, with five quotes from `M05` including “New features in Alpha”. KEP-4033 had a mismatched quote and KEP-127 was insufficient evidence. Berkeley Item 24 cited three exact passages from `M05`. The catalog cited the ISBN, year, publisher and language in `catalog-edition`. All three target reasons ended abruptly at the 600-character limit, and the catalog explanation ended with a stray character. The verifier checks references. It cannot establish whether the explanation is complete.

### Offline, zero keys

| Command | What it proves |
| --- | --- |
| `node evaluation/m4/score.mjs` | Rebuilds the M4 score table, timings and spend from frozen labels and saved responses |
| `npm run verify:evidence` | Replays both saved reviews, all three catalog receipts and the four M4 runs against committed records |
| `node examples/library-catalog/review.mjs --offline` | Rechecks every citation in a catalog receipt against its trace |
| `npm test` | The offline unit suite with a stubbed provider |

The unit and evidence suites load [`scripts/offline.mjs`](scripts/offline.mjs) first. It disables global `fetch`, so a check that tried to reach the network would fail instead of passing quietly.

## ✅ CI, testing and evidence verification

[TraceVerdict CI](.github/workflows/ci.yml) runs seven parallel jobs on every push and pull request. **CI gate** passes only when all seven succeed, and skipped or cancelled jobs also block it.

| Job | What it checks |
| --- | --- |
| Lint | Oxlint with React hooks, Next.js and TypeScript rules. Warnings fail. |
| Type check | Next route types are generated, then TypeScript checks the app, API and tests. |
| Unit tests and coverage | The offline Node suite with V8 line, branch and function coverage of loaded modules. |
| Offline evidence and evaluation | Saved reviews, catalog receipts and M4 runs replayed against committed records. |
| Production build, E2E and accessibility | One production build and Chromium Playwright across both cases, motion, navigation and mocked review outcomes, plus keyboard and axe WCAG 2.0–2.2 A/AA scans. |
| Dependency audit | `npm audit` including dev dependencies. High or critical advisories fail. |
| Secret scan | Checksum-verified Gitleaks over the full fetched history, with redaction. |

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

Actions are pinned by commit. Jobs get read-only repository access, and the gate itself has no permissions. CI uses no project secrets, paid calls, deployment commands or public review quota. Playwright blocks external and unmocked API requests. The [CI guide](docs/ci.md) explains each job, coverage, artifacts and how to reproduce a failure locally.

After a release, `npm run test:production` opens the public site signed out at desktop and phone sizes with API requests blocked. It exercises the intro, both saved verdicts, the evidence lines and footer navigation.

## 🌐 Deployment

The Hobby project `traceverdict` uses Vercel’s GitHub integration for `Asembris/TraceVerdict`. A feature-branch push creates a protected preview. A push to `main` starts a production build alongside GitHub Actions. Vercel assigns [traceverdict.vercel.app](https://traceverdict.vercel.app) only after the build succeeds **and** GitHub’s **CI gate** passes for that commit.

- In Vercel, keep Git access to the repository, production branch `main` and automatic production domain assignment. Keep the [Deployment Check](https://vercel.com/docs/deployment-checks) for GitHub check name `CI gate`: production only, block domain assignment, 30-minute timeout. Update the check if the job is renamed.
- Vercel is the sole deployer. Avoid parallel deploy hooks, CLI releases and Actions deploy steps. If promotion stalls, compare the deployment SHA with the `main` push run and inspect the check before retrying.
- Set the server-side `REVIEW_PROVIDER` and its matching key in the intended Vercel environment, then redeploy. Keep `REVIEW_API_TOKEN` and the existing Upstash connection. That means `KV_REST_API_URL` and `KV_REST_API_TOKEN`, or their `UPSTASH_REDIS_REST_*` equivalents. Reuse the Redis resource and quota key across releases. GitHub needs no deployment token.

The public demo uses an atomic Redis reservation shared by both examples and every instance on that store. It allows three public attempts in total, provider failures included. It blocks new public model calls once the budget is spent or if the store is unavailable. The saved review stays available either way.

## 🚧 Honest limitations

- **The evaluation is small.** M4 has four traces and 11 items with exactly one confirmed mistake. Detection is *untested* on three of the four traces. The results show the reviewer behaving well on this cohort. They are not a benchmark.
- **One false alert, one hedge, two over-calls.** B1028 Item 33 was alerted against the frozen label. K34 `KEP-3973` came back `insufficient_evidence` because the release note did not settle it. On K33, `KEP-4974` and `KEP-4004` were called supported corrections where the labels judged the answers materially unchanged. Neither raised an alert.
- **The server verifies existence, not meaning.** It proves that every cited quote or field appears exactly in a message before the final answer, and that corrections and contradictions cite a source. Whether that evidence *supports* the verdict is the reviewer model's judgment, from a single call to the configured provider. The saved examples, original catalog receipts and M4 scores describe the original OpenAI runs. An `insufficient_evidence` verdict can verify with no citations at all.
- **It needs structure.** Answers must carry `findings` with stable `item_id`s, and only the last two such answers are compared. Free-text agents need an adapter like the catalog example's.
- **Citations can fail verification.** The original catalog review was `unverifiable` because its quote did not occur in the cited message. The rejected quote was not kept, so the exact cause is unknown. Later replays of the same trace verified with field citations, but any review can still return a citation that fails, and such findings are never promoted to alerts.
- **Fresh public reviews are scarce by design.** Three attempts in total across every visitor and instance. Once spent, the desk shows the saved capture.
- **Costs are estimates** from reported token usage at standard published prices, not invoices.
- **Two curated runs in the UI.** Authorized callers can review any trace that meets the [input format](#api-reference) over HTTP, but the desk renders only `K35` and `B09`.
- **No license file yet.** The repository does not currently grant an open-source license.

## 🗂 Project structure

```text
TraceVerdict/
├── app/                      Next.js App Router: the desk, intro, header, footer and review panel
│   ├── api/review/route.ts   POST /api/review on the Node runtime, 120 s max duration
│   ├── page.tsx, berkeley/   The Kubernetes (/) and Berkeley (/berkeley) runs
│   ├── desk.tsx, inspector.tsx, review-panel.tsx
│   ├── publication.tsx       Decision link, reason and demo policy on the desk
│   └── intro.tsx, landing.ts Three.js intro that lands the real page
├── publication-gate.ts       Snapshot, baseline and evidence checks before publication
├── review-api.ts             Validation, provider call, strict schema, error contract
├── review-trace.ts           Trace parsing and the simple-diff baseline
├── review-findings.ts        Verdicts, citation verification, alerts
├── review-evidence.ts        Exact quote and JSON Pointer field matching
├── review-access.ts          Bearer token check and the atomic Redis demo quota
├── trace.ts, examples.ts     Curated claims and evidence lines for the two desk runs
├── saved-reviews.ts          Capture endpoint, commit, date and SHA-256 pins
├── traces/                   Original K35 and B09 traces, plus reviews/ with the saved M2 responses
├── evaluation/m4/            Plan, cases, frozen labels, sources, runs, scorer and report
├── examples/
│   ├── publish.ts            Offline publisher that writes only an allowed answer
│   └── library-catalog/      External agent, review adapter and three receipts
├── scripts/                  offline.mjs (disables fetch) and verify-evidence.mjs
├── docs/                     CI guide and README assets (hero generated by docs/assets/hero/build.py)
├── *.test.ts                 Offline Node unit tests
└── *.spec.ts                 Playwright E2E, accessibility and opt-in production checks
```

## 🔎 Trace provenance

Both desk fixtures come from the earlier trace-checker experiment at `D:\check_valid\trace-checker-experiment`.

| Run | Original capture | Public records in the capture |
| --- | --- | --- |
| Kubernetes `K35` | `runs/K35/visible-trace.json` | Kubernetes v1.35 Sneak Peek (`K35-S1`) and the [official release announcement](https://kubernetes.io/blog/2025/12/17/kubernetes-v1-35-release/) (`K35-S2`) |
| Berkeley `B09` | `runs/B09/visible-trace.json` | September 9, 2025 Berkeley City Council eAgenda (`B09-S1`) and [Annotated Agenda](https://berkeleyca.gov/sites/default/files/city-council-meetings/2025-09-09%20Annotated%20Agenda%20-%20Council_0.pdf) (`B09-S2`) |

The embedded source IDs, URLs and SHA-256 hashes match the experiment’s `source-manifest.json` and the public documents archived in `sources/`. The fixtures preserve the decoded messages and their order. Offline checks re-verify the saved evidence against both traces.

The README hero is generated, not drawn. [`docs/assets/hero/build.py`](docs/assets/hero/build.py) reads the quoted lines, answers and verdicts straight from `traces/` and asserts them before outlining the app's own fonts. The animation cannot claim anything the committed evidence does not say. Screenshots were captured from the production domain with API requests blocked.

## 🧰 Built for agent builders

Built for **Agent Stack 48** in **Tools & Toolkits for AI Agents**.

- **[Review API](#api-reference)** — Submit a chronological trace and get the diff, findings, alerts and provider metadata.
- **[Publication gate](publication-gate.ts)** — Recheck the complete answer and evidence before choosing `HOLD`, `HUMAN_REVIEW` or `ALLOW`. The [file publisher](examples/publish.ts) enforces the decision.
- **[Catalog adapter](examples/library-catalog/review.mjs)** — Connect a separate agent and replay its receipts offline.
- **[Review desk](https://traceverdict.vercel.app)** — Follow a verdict to its original message and public source.

<div align="center">
<br/>
<img src="docs/assets/mark.svg" width="72" alt="TraceVerdict mark: a logged line, a highlighted line and the reviewer's thread between them.">
<br/>
<sub><b>Follow the claim. Check the evidence. Decide what goes live.</b></sub>
</div>
