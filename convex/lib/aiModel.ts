// The AI model for Ask AI and the AI Line assistant. Change it here only.
export const AI_MODEL = "claude-opus-5-5";

// How much the model thinks before answering. Claude Opus 5.5 defaults to "medium";
// set explicitly so a model change doesn't silently change cost or quality.
export const AI_EFFORT = "medium" as const;

// If the model declines a request for safety reasons, the API retries it on a
// fallback model it chooses ("default" routing) within the same call.
export const AI_FALLBACK_BETA = "server-side-fallback-2026-07-01";

export const MAX_OUTPUT_TOKENS = 8000;

// How long to wait for one attempt. The SDK's default is 10 minutes, which would leave
// a student waiting and could outlast the Convex action, so the request would never be
// given back. There's one retry, so the longest wait is about twice this.
export const AI_TIMEOUT_MS = 60_000;
