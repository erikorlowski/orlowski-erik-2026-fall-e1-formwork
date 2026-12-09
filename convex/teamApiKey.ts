// A Team's own Anthropic API key. The Team's AI requests (Ask AI and the AI
// Line assistant) use it, and a Team without one has no AI.
//
// The key is write-only: no function returns it, or any part of it, to a
// client. Clients only learn whether a key is set. It is checked with Anthropic
// before it's saved, and stored encrypted (lib/secretBox.ts), so it can't be
// read from the dashboard either. Only the AI actions decrypt it, to call the
// model, and it is never logged.
import { action, env, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { components, internal } from "./_generated/api";
import { v, type Infer } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { getAuthUserId } from "@convex-dev/auth/server";
import { HOUR, RateLimiter } from "@convex-dev/rate-limiter";
import { getTeamIfSignedIn, isActivated, notActivated, notSignedIn, requireTeam, teamForUser } from "./lib/team";
import { open, seal } from "./lib/secretBox";

/** Saving a key calls Anthropic, so a tab (or a script) can't do it in a loop. */
const saveLimiter = new RateLimiter(components.rateLimiter, {
  saveTeamApiKey: { kind: "token bucket", rate: 10, period: HOUR, capacity: 5 },
});

/** Roughly the shape of an Anthropic API key. Anthropic checks it for real. */
const KEY_PATTERN = /^sk-ant-[A-Za-z0-9_-]{20,300}$/;

/* ---------- For the page ---------- */

/** Whether the signed-in Team has its own key, and since when. Never the key itself. Null when signed out. */
export const status = query({
  args: {},
  returns: v.union(v.null(), v.object({ hasKey: v.boolean(), savedAt: v.union(v.null(), v.number()) })),
  handler: async (ctx) => {
    const signedIn = await getTeamIfSignedIn(ctx);
    if (signedIn === null) return null;
    const { team } = signedIn;
    if (team === null) return { hasKey: false, savedAt: null };
    const row = await ctx.db
      .query("teamApiKeys")
      .withIndex("by_teamId", (q) => q.eq("teamId", team._id))
      .unique();
    return { hasKey: row !== null, savedAt: row?.savedAt ?? null };
  },
});

/**
 * Save the Team's key (replacing any earlier one) after Anthropic accepts it.
 * The result says only whether it worked.
 */
const saveResult = v.union(
    v.object({ status: v.literal("saved") }),
    v.object({
      status: v.literal("error"),
      userError: v.union(
        // Doesn't look like an Anthropic API key
        v.object({ error: v.literal("INVALID_FORMAT") }),
        // Anthropic doesn't accept it (wrong, revoked or disabled)
        v.object({ error: v.literal("KEY_REJECTED") }),
        // Anthropic couldn't be reached to check it: try again
        v.object({ error: v.literal("CHECK_FAILED") }),
        v.object({ error: v.literal("RATE_LIMITED"), retryAfterMs: v.number() }),
        // TEAM_API_KEY_SECRET isn't set on the deployment
        v.object({ error: v.literal("NOT_SET_UP") }),
      ),
    }),
);

const startSaveResult = v.union(
  v.object({ ok: v.literal(true), teamId: v.id("teams") }),
  v.object({ ok: v.literal(false), retryAfterMs: v.number() }),
);

export const save = action({
  args: { apiKey: v.string() },
  returns: saveResult,
  handler: async (ctx, args): Promise<Infer<typeof saveResult>> => {
    // getAuthUserId's ctx type expects a query ctx's runQuery signature; an action's works the same at runtime
    const userId = await getAuthUserId(ctx as unknown as Parameters<typeof getAuthUserId>[0]);
    if (userId === null) throw notSignedIn();
    const apiKey = args.apiKey.trim();
    if (!KEY_PATTERN.test(apiKey)) return { status: "error" as const, userError: { error: "INVALID_FORMAT" as const } };
    const secret = env.TEAM_API_KEY_SECRET;
    if (!secret) {
      console.error("A team tried to save an API key, but TEAM_API_KEY_SECRET isn't set");
      return { status: "error" as const, userError: { error: "NOT_SET_UP" as const } };
    }

    const started: Infer<typeof startSaveResult> = await ctx.runMutation(internal.teamApiKey.startSave, { userId });
    if (!started.ok) {
      return { status: "error" as const, userError: { error: "RATE_LIMITED" as const, retryAfterMs: started.retryAfterMs } };
    }

    const check = await checkWithAnthropic(apiKey);
    if (check !== "ok") return { status: "error" as const, userError: { error: check } };

    const sealed = await seal(secret, apiKey, started.teamId);
    await ctx.runMutation(internal.teamApiKey.store, { teamId: started.teamId, ...sealed });
    return { status: "saved" as const };
  },
});

/** Remove the Team's key: AI is off for the Team until it saves another. */
export const remove = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const team = await requireTeam(ctx);
    const row = await ctx.db
      .query("teamApiKeys")
      .withIndex("by_teamId", (q) => q.eq("teamId", team._id))
      .unique();
    if (row !== null) await ctx.db.delete("teamApiKeys", row._id);
    return null;
  },
});

/**
 * Ask Anthropic whether the key works, with the cheapest call there is (list
 * one model). Neither the key nor Anthropic's answer is logged.
 */
async function checkWithAnthropic(apiKey: string): Promise<"ok" | "KEY_REJECTED" | "CHECK_FAILED"> {
  try {
    const response = await fetch("https://api.anthropic.com/v1/models?limit=1", {
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    });
    if (response.ok) return "ok";
    if (response.status === 401 || response.status === 403) return "KEY_REJECTED";
    console.warn(`Checking a team's API key failed with status ${response.status}`);
    return "CHECK_FAILED";
  } catch {
    console.warn("Checking a team's API key failed to connect");
    return "CHECK_FAILED";
  }
}

/* ---------- Internal ---------- */

/** Checks the account is activated and takes a token from its save limit. */
export const startSave = internalMutation({
  args: { userId: v.id("users") },
  returns: startSaveResult,
  handler: async (ctx, { userId }) => {
    if (!(await isActivated(ctx, userId))) throw notActivated();
    const team = await teamForUser(ctx, userId);
    const limit = await saveLimiter.limit(ctx, "saveTeamApiKey", { key: team._id });
    if (!limit.ok) return { ok: false as const, retryAfterMs: limit.retryAfter };
    return { ok: true as const, teamId: team._id };
  },
});

export const store = internalMutation({
  args: { teamId: v.id("teams"), ciphertext: v.string(), iv: v.string() },
  returns: v.null(),
  handler: async (ctx, { teamId, ciphertext, iv }) => {
    const existing = await ctx.db
      .query("teamApiKeys")
      .withIndex("by_teamId", (q) => q.eq("teamId", teamId))
      .unique();
    const fields = { teamId, ciphertext, iv, savedAt: Date.now() };
    if (existing === null) await ctx.db.insert("teamApiKeys", fields);
    else await ctx.db.replace("teamApiKeys", existing._id, fields);
    return null;
  },
});

/** For the AI actions: whether the account is activated, and its Team's sealed key if it has one. */
export const sealedForUser = internalQuery({
  args: { userId: v.id("users") },
  returns: v.object({
    activated: v.boolean(),
    sealed: v.union(v.null(), v.object({ teamId: v.id("teams"), ciphertext: v.string(), iv: v.string() })),
  }),
  handler: async (ctx, { userId }) => {
    const activated = await isActivated(ctx, userId);
    const team = await ctx.db
      .query("teams")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .unique();
    if (!activated || team === null) return { activated, sealed: null };
    const row = await ctx.db
      .query("teamApiKeys")
      .withIndex("by_teamId", (q) => q.eq("teamId", team._id))
      .unique();
    return { activated, sealed: row === null ? null : { teamId: team._id, ciphertext: row.ciphertext, iv: row.iv } };
  },
});

/** Opens a sealed key in an action. Null when it can't be opened (e.g. TEAM_API_KEY_SECRET changed). */
export async function openTeamKey(sealed: { teamId: Id<"teams">; ciphertext: string; iv: string }): Promise<string | null> {
  if (!env.TEAM_API_KEY_SECRET) return null;
  return await open(env.TEAM_API_KEY_SECRET, sealed, sealed.teamId);
}
