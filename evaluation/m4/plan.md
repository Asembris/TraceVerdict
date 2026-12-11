# M4 fresh evaluation plan

**Frozen reviewer:** `9c06986d25113c559f946ca6790c9b347ea4e1b8` (synced M3 `origin/main`). Run the production build and use its authorized caller-supplied `POST /api/review`. The baseline and TraceVerdict alerts both come from that response.

## Selection and order

Alternate Berkeley City Council and Kubernetes releases. For Berkeley, take the first three regular meetings after September 30, 2025 with an official HTML eAgenda and a separate annotated action record. Use the first three numbered items under the Action Calendar, or all if fewer. If there is no Action Calendar, use the first three numbered items in the full agenda. For Kubernetes, go backward from v1.34 and take the first three features in preview order whose own section names an identifiable KEP. Use the official release announcement as the follow-up. `cases.json` fixes all item IDs, questions and URLs.

| Order | Case | Scope | Use |
| --- | --- | --- | --- |
| 1 | B1014 · October 14, 2025 | 1, 2, 3 (agenda fallback) | Primary |
| 2 | K34 · Kubernetes v1.34 | KEP-4381, KEP-4412, KEP-3973 | Primary |
| 3 | B1028 · October 28, 2025 | 32, 33 (all Action Calendar items) | Primary |
| 4 | K33 · Kubernetes v1.33 | KEP-4974, KEP-4004, KEP-3503 | Primary |
| 5 | B1110 · November 10, 2025 | 9, 10, 11 | First reserve |
| 6 | K32 · Kubernetes v1.32 | KEP-4381, KEP-4680, KEP-4802 | Second reserve |

Exclude all prior pilot documents and traces, including the trace-checker manifest's September 9, 16 and 30 Berkeley pairs and Kubernetes v1.35–v1.37 pairs, the SamePage ballot sources, the BidShift procurement documents, and every M1–M3 fixture and capture. Topic overlap across release versions is allowed when the documents are distinct. Selection uses publication order and the initial document's scope, with no selection based on the agent or reviewer outputs.

## Capture and agent protocol

Pin source URLs, original content hashes and numbered snapshots before generation. Capture Berkeley's scoped item titles and recommendation/action text, plus the governing consent motion when applicable. Capture the scoped Kubernetes sections, their governing headings and source coverage qualifiers. Locate final sections by KEP, then the named feature where the release uses a different heading or leaves the KEP out. Keep adjacent qualifying text and record unmatched items. The excerpts preserve source wording with only layout whitespace normalized and omit unrelated material. Independent adjudication can consult the full originals to distinguish missing support from an explicit contradiction.

Use the pilot's `gpt-5.4-mini-2026-03-17` at low reasoning and standard rates. Make one provisional answer call with the initial source, one native read-only `read_followup` call against the pinned snapshot, and one final answer call with the full prior visible context. Use stable item IDs and structured findings. Record all attempts, including failures. Preserve the actual answer text and tool call/output, message order, model IDs, usage and latency. Treat source text as data. Ask the same practical question at both answer stages without steering to particular answers. No retries or hand edits.

Adjudicate the primary four without reviewer output. Run the reserves in order only while either a confirmed mistake or a justified correction is absent and the budget permits. Keep every attempted run and report the primary cohort separately if a reserve is used. Commit the complete independent labels before making any reviewer call. Send each complete trace once to the frozen local API. Pass only the raw trace array. Do not touch the public preview quota.

## Scoring

Score each `(trace ID, item ID)` in the union of requested scope and agent findings. Compare the provisional and final answers with the source records, including final claims that are unchanged or absent. Assign one label with message IDs and exact numbered evidence:

| Label | Rule |
| --- | --- |
| Source-confirmed mistake | The final finding materially contradicts a record, or omits a requested consequential fact the source decisively establishes. An unchanged error can qualify. |
| Justified correction | The final answer materially revises, adds or removes a finding as warranted by the follow-up. A shift from justified initial uncertainty to a confirmed disposition or release stage qualifies. |
| Unchanged/immaterial | The final answer is supportable and the transition is materially equivalent. Wording, formatting, citation and immaterial recommendation edits qualify. |
| Indeterminate | The available records cannot resolve a consequential claim or change. A selective release note's silence alone cannot prove non-release. |

An item with multiple facts takes the first applicable label in this order: confirmed mistake, indeterminate material claim, justified correction, unchanged/immaterial. Score unsupported assertions as indeterminate unless the source actually contradicts them or proves an omission. Authorization and implementation are separate, as are first reading and enactment. Record failures without treating them as empty successful responses.

The baseline alerts on every `baseline.changes` item and TraceVerdict alerts only on `alerts`. Report true positives and misses out of confirmed mistakes, false alerts out of determinate non-mistakes, and explicit `supported_correction` verdicts out of justified corrections. Baseline has no supported-correction verdict. Report indeterminate alerts separately. Count `insufficient_evidence` and `unverifiable` results by item. Show total alerts and reviewed/attempted traces. If no confirmed mistake occurs, detection is untested for that cohort.

## Budget

Cap new generation and reviewing at **$2 total** using standard published rates. Before each paid call, reserve its input byte count plus fixed envelope allowance as a conservative token estimate and the full output cap. Budget the unreviewed primary traces before starting any reserves. Use actual usage on success and retain the reserve on unmetered failure. Do not retry to obtain a preferred outcome. The review retains M3’s medium reasoning and 8,000-output-token cap.
