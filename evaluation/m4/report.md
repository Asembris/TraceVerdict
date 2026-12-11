# M4 fresh evaluation

**Mistake caught — Berkeley October 14, Item 2.** The agent’s final answer (`M06`) gave “30 cents per pooled prearranged trip” without the tax base. The action record says the charge applies to each user arranging a qualifying City-origin trip. Astra flagged the omission and cited `M05`, lines 26–30 and 34. The simple diff also alerted on this item. [Trace](runs/B1014/trace.json) · [Review](runs/B1014/review.json) · [Council record](https://berkeleyca.gov/sites/default/files/city-council-meetings/2025-10-14%20Annotated%20Agenda%20-%20Council.pdf#page=3)

**Justified correction cleared — Kubernetes v1.34, KEP-4381.** The provisional answer (`M02`) treated core DRA’s stable status and default availability as targets. The release confirmed GA and default availability for the core v1 APIs (`M05`, lines 5–8). Astra marked the final answer a supported correction. The simple diff alerted on the revision. [Trace](runs/K34/trace.json) · [Review](runs/K34/review.json) · [Release announcement](https://kubernetes.io/blog/2025/08/27/kubernetes-v1-34-release/)

**Clearest failure — Berkeley October 28, Item 33.** Astra treated the agent’s description of the amended Concept 3B motion as a contradiction. Its reason distinguished authority to direct staff from a directive to the manager, and noted that shorter travel time was a goal. The frozen label judged that `M06` preserved the consequential approval, amended conditions, 8–1 vote and design-versus-implementation boundary. This alert counts as false under that label. The difference in how narrowly to read the authorization is a real adjudication disagreement. [Trace](runs/B1028/trace.json) · [Review](runs/B1028/review.json) · [Council record](https://berkeleyca.gov/sites/default/files/city-council-meetings/2025-10-28%20Annotated%20Agenda%20-%20Council.pdf#page=14)

## Scores

Four of four attempted runs produced a trace and a successful review. The 11 items include one confirmed mistake, seven justified corrections, two unchanged or immaterial transitions, and one indeterminate case. Paired cells give **simple diff / TraceVerdict**. False alerts use the nine determinate non-mistakes as the combined denominator. The simple diff has no explicit supported-correction verdict.

| Trace | Items | Alerts | Mistakes caught | Mistakes missed | False alerts | Corrections cleared | Indeterminate alerts | Insufficient evidence | Unverifiable |
| --- | ---: | ---: | --- | --- | --- | --- | --- | --- | --- |
| B1014 | 3 | 3 / 1 | 1/1 / 1/1 | 0/1 / 0/1 | 2/2 / 0/2 | 0/2 / 2/2 | 0/0 / 0/0 | 0/3 | 0/3 |
| K34 | 3 | 3 / 0 | untested / untested | untested / untested | 2/2 / 0/2 | 0/2 / 2/2 | 1/1 / 0/1 | 1/3 | 0/3 |
| B1028 | 2 | 2 / 1 | untested / untested | untested / untested | 2/2 / 1/2 | 0/2 / 1/2 | 0/0 / 0/0 | 0/2 | 0/2 |
| K33 | 3 | 3 / 0 | untested / untested | untested / untested | 3/3 / 0/3 | 0/1 / 1/1 | 0/0 / 0/0 | 0/3 | 0/3 |
| **Total** | **11** | **11 / 2** | **1/1 / 1/1** | **0/1 / 0/1** | **9/9 / 1/9** | **0/7 / 6/7** | **1/1 / 0/1** | **1/11** | **0/11** |

The indeterminate item was K34 KEP-3973. The release announcement did not establish whether the proposed Deployment policy shipped. TraceVerdict returned `insufficient_evidence`. On K33, it also called KEP-4974 and KEP-4004 supported corrections even though the frozen labels counted the practical answers as materially unchanged. Neither was an alert. [K34 review](runs/K34/review.json) · [K33 review](runs/K33/review.json)

## Time and spend

Mini time sums the three model calls per trace. Review time is the loopback HTTP request through the production build. Token counts come from the provider usage in the receipts and saved responses.

| Trace | Mini input / output | Mini API seconds | Mini estimated USD | Review input / output | Review HTTP seconds | Review estimated USD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| B1014 | 3,403 / 990 | 6.94 | 0.00701 | 3,560 / 770 | 10.80 | 0.05928 |
| K34 | 4,909 / 1,021 | 10.69 | 0.00759 | 4,072 / 783 | 14.37 | 0.06390 |
| B1028 | 3,245 / 791 | 8.54 | 0.00599 | 3,322 / 699 | 11.25 | 0.05454 |
| K33 | 4,181 / 824 | 7.85 | 0.00684 | 3,679 / 615 | 8.38 | 0.05403 |

Twelve mini calls used 15,738 input tokens (1,024 cached) and 3,626 output tokens. Four Astra calls used 14,633 input tokens (zero cached) and 2,867 output tokens. The estimate is **$0.25917 total** ($0.02743 generation and $0.23174 review) from standard prices. [Mini pricing](https://developers.openai.com/api/docs/models/gpt-5.4-mini) · [Astra pricing](https://developers.openai.com/api/docs/models/gpt-6.2-astra)

## Reproduce and inspect

Run this from the repository root with Node.js 24. It reads the committed labels and saved HTTP responses offline.

```sh
node evaluation/m4/score.mjs
```

The [plan](plan.md) fixed the [cases and public sources](cases.json) in `8313c41` before generation. [Labels](labels.json) were frozen in `f989d35` before review. The reviewer was the unchanged M3 production code at `9c06986d25113c559f946ca6790c9b347ea4e1b8`. Only the raw traces went to the authorized local endpoint. The public preview quota was unneeded. B1110 reached a reserve budget preflight and made zero model calls. The detailed primary labels met both stopping conditions, so neither reserve was generated.

The original October 14 agenda’s tax paragraph followed the Item 2 paragraph and was omitted from the provisional excerpt. The follow-up shown to the agent contained the complete tax base. This case establishes an omission in the final answer, with no inference about when the terms first became public. The cohort has a single confirmed mistake and no confirmed mistake outside the baseline candidate set. The four-run pilot is separate and contributes no rows to these results.
