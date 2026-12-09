// The Team AI budget (Workflow 15): one request per Ask AI question or AI Line
// assistant request, counted per Team per calendar month (UTC).
import { internalMutation, query } from "./_generated/server";
import { ConvexError, v } from "convex/values";
import { MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { DEFAULT_MONTHLY_AI_LIMIT, getTeamIfSignedIn, isActivated, MONTH_PATTERN, monthOf, teamForUser } from "./lib/team";

/**
 * Per Team, so one tab (or a script) can't fire AI requests in a loop: up to 3 in
 * quick succession, then one every 6 seconds.
 */
export const aiRateLimiter = new RateLimiter(components.rateLimiter, {
  aiRequest: { kind: "token bucket", rate: 10, period: MINUTE, capacity: 3 },
});

const budget = { month: v.string(), used: v.number(), limit: v.number() };

async function usageRow(ctx: MutationCtx, teamId: Id<"teams">, month: string) {
  return await ctx.db
    .query("aiUsage")
    .withIndex("by_teamId_and_month", (q) => q.eq("teamId", teamId).eq("month", month))
    .unique();
}

/**
 * How many AI requests the Team has used in `month` and its limit. Live for
 * everyone on the Team. The client passes the current UTC month ("YYYY-MM"),
 * because queries don't read the clock. Null when signed out.
 */
export const current = query({
  args: { month: v.string() },
  returns: v.union(v.null(), v.object({ month: v.string(), used: v.number(), limit: v.number() })),
  handler: async (ctx, { month }) => {
    if (!MONTH_PATTERN.test(month)) throw new ConvexError({ code: "INVALID_MONTH" as const });
    const signedIn = await getTeamIfSignedIn(ctx);
    if (signedIn === null) return null;
    const { team } = signedIn;
    if (team === null) return { month, used: 0, limit: DEFAULT_MONTHLY_AI_LIMIT };
    const row = await ctx.db
      .query("aiUsage")
      .withIndex("by_teamId_and_month", (q) => q.eq("teamId", team._id).eq("month", month))
      .unique();
    return { month, used: row?.count ?? 0, limit: team.monthlyAiLimit };
  },
});

/**
 * Check and count one AI request in a single step, before the model is called.
 * Refuses when the Team's limit for this month is reached, or when the Team is
 * sending requests too fast, or when the account isn't activated. Called by the AI
 * actions with the signed-in user's id.
 */
export const reserve = internalMutation({
  args: { userId: v.id("users") },
  returns: v.union(
    v.object({ ok: v.literal(true), ...budget }),
    v.object({ ok: v.literal(false), reason: v.literal("BUDGET_USED_UP"), ...budget }),
    v.object({ ok: v.literal(false), reason: v.literal("RATE_LIMITED"), retryAfterMs: v.number(), ...budget }),
    v.object({ ok: v.literal(false), reason: v.literal("NOT_ACTIVATED") }),
  ),
  handler: async (ctx, { userId }) => {
    if (!(await isActivated(ctx, userId))) return { ok: false as const, reason: "NOT_ACTIVATED" as const };
    const team = await teamForUser(ctx, userId);
    const month = monthOf(Date.now());
    const row = await usageRow(ctx, team._id, month);
    const used = row?.count ?? 0;
    if (used >= team.monthlyAiLimit) {
      return { ok: false as const, reason: "BUDGET_USED_UP" as const, month, used, limit: team.monthlyAiLimit };
    }
    const rate = await aiRateLimiter.limit(ctx, "aiRequest", { key: team._id });
    if (!rate.ok) {
      return { ok: false as const, reason: "RATE_LIMITED" as const, retryAfterMs: rate.retryAfter, month, used, limit: team.monthlyAiLimit };
    }
    if (row === null) {
      await ctx.db.insert("aiUsage", { teamId: team._id, month, count: 1 });
    } else {
      await ctx.db.patch("aiUsage", row._id, { count: used + 1 });
    }
    return { ok: true as const, month, used: used + 1, limit: team.monthlyAiLimit };
  },
});

/** Give a request back when the model call failed. Uses the month it was counted in. */
export const release = internalMutation({
  args: { userId: v.id("users"), month: v.string() },
  returns: v.null(),
  handler: async (ctx, { userId, month }) => {
    const team = await teamForUser(ctx, userId);
    const row = await usageRow(ctx, team._id, month);
    if (row !== null && row.count > 0) {
      await ctx.db.patch("aiUsage", row._id, { count: row.count - 1 });
    }
    return null;
  },
});
