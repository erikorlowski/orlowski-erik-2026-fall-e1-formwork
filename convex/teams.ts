import { internalMutation, query } from "./_generated/server";
import { ConvexError, v } from "convex/values";
import { components } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { getAuthUserId } from "@convex-dev/auth/server";
import { DEFAULT_MONTHLY_AI_LIMIT, teamForUser, teamNameOf } from "./lib/team";

/**
 * The signed-in Team, for the Top Bar, with its account's email address and
 * whether the account is activated (when not, show the activation form: every
 * other function treats the account as signed out). Null when signed out.
 */
export const current = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      name: v.string(),
      monthlyAiLimit: v.number(),
      email: v.union(v.null(), v.string()),
      activated: v.boolean(),
    }),
  ),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    const user = await ctx.db.get("users", userId);
    if (user === null) return null;
    const account = { email: user.email ?? null, activated: user.activated === true };
    const team = await ctx.db
      .query("teams")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .unique();
    if (team !== null) return { name: team.name, monthlyAiLimit: team.monthlyAiLimit, ...account };
    return { name: await teamNameOf(ctx, userId), monthlyAiLimit: DEFAULT_MONTHLY_AI_LIMIT, ...account };
  },
});

/**
 * Change a Team's monthly AI limit (internal: run from the Convex dashboard or CLI,
 * e.g. `npx convex run teams:setMonthlyAiLimit '{"teamName": "Robo Rams", "limit": 300}'`).
 */
export const setMonthlyAiLimit = internalMutation({
  args: { teamName: v.string(), limit: v.number() },
  returns: v.union(v.null(), v.object({ name: v.string(), monthlyAiLimit: v.number() })),
  handler: async (ctx, { teamName, limit }) => {
    if (!Number.isInteger(limit) || limit < 0) throw new ConvexError({ code: "INVALID_LIMIT" as const });
    const userId = await ctx.runQuery(components.authUsername.public.getUserIdByUsername, { username: teamName });
    if (userId === null) return null;
    const team = await teamForUser(ctx, userId as Id<"users">);
    await ctx.db.patch("teams", team._id, { monthlyAiLimit: limit });
    return { name: team.name, monthlyAiLimit: limit };
  },
});
