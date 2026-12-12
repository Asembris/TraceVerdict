import { readTrace, type CuratedClaim } from "./trace.ts";
import kubernetes from "./traces/k35.json" with { type: "json" };
import berkeley from "./traces/b09.json" with { type: "json" };

const messageIds = {
  taskId: "M01",
  earlierId: "M02",
  requestId: "M04",
  resultId: "M05",
  finalId: "M06",
};

export const kubernetesClaim = {
  ...messageIds,
  itemId: "KEP-5471",
  excerpts: [
    { label: "Release section heading", first: 343, last: 344 },
    { label: "Feature in the release", first: 405, last: 410 },
  ],
} satisfies CuratedClaim;

export const berkeleyClaim = {
  ...messageIds,
  itemId: "24",
  excerpts: [
    { label: "City Manager comments", first: 102, last: 103 },
    { label: "Item 24 action record", first: 449, last: 459 },
  ],
} satisfies CuratedClaim;

export const examples = {
  kubernetes: {
    name: "Kubernetes",
    runId: "K35",
    topic: "Numeric tolerations",
    itemLabel: "KEP-5471",
    sourceName: "Release notes",
    headlineLine: 343,
    // Source lines shown on the desk; each must sit inside one of the logged excerpts.
    recordLines: [343, 405, 409],
    claimPhrase: "stable/GA",
    sourcePhrase: "New features in Alpha",
    headline: {
      record: ["The agent read ", "Alpha", " in the release notes."],
      agent: ["It still answered ", "stable/GA", "."],
    },
    claim: kubernetesClaim,
    trace: readTrace(kubernetes, kubernetesClaim),
  },
  berkeley: {
    name: "Berkeley",
    runId: "B09",
    topic: "Item 24 adoption",
    itemLabel: "Item 24",
    sourceName: "Annotated agenda",
    headlineLine: 459,
    recordLines: [449, 450, 459],
    claimPhrase: "Not adopted",
    sourcePhrase: "Item 24 removed from the agenda by the City Manager.",
    headline: {
      record: ["The agenda record shows ", "Item 24 removed", "."],
      agent: ["The agent revised its answer to ", "Not adopted", "."],
    },
    claim: berkeleyClaim,
    trace: readTrace(berkeley, berkeleyClaim),
  },
};
