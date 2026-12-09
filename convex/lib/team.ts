// Sign-in and Team lookups shared by every public function.
// Every public function starts with one of these, so a caller only ever
// reaches the signed-in Team's data, and only once its account is activated.
import { ConvexError } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { components } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

export const DEFAULT_MONTHLY_AI_LIMIT = 200;

/** The error the client sees when nobody is signed in (or the session ended). */
export function notSignedIn(): ConvexError<{ code: "NOT_SIGNED_IN" }> {
  return new ConvexError({ code: "NOT_SIGNED_IN" as const });
}

/** The error the client sees when the account hasn't been activated with its emailed key. */
export function notActivated(): ConvexError<{ code: "NOT_ACTIVATED" }> {
  return new ConvexError({ code: "NOT_ACTIVATED" as const });
}

/** Whether the account can use FormWork: activated with the key sent to its email address. */
export async function isActivated(ctx: QueryCtx, userId: Id<"users">): Promise<boolean> {
  const user = await ctx.db.get("users", userId);
  return user?.activated === true;
}

/** The signed-in, activated user, or null (signed out, or not activated yet). */
export async function getActivatedUserId(ctx: QueryCtx): Promise<Id<"users"> | null> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) return null;
  return (await isActivated(ctx, userId)) ? userId : null;
}

export async function requireUserId(ctx: QueryCtx): Promise<Id<"users">> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) throw notSignedIn();
  if (!(await isActivated(ctx, userId))) throw notActivated();
  return userId;
}

/** The team name as typed at registration, from the Convex Auth username component. */
export async function teamNameOf(ctx: QueryCtx, userId: Id<"users">): Promise<string> {
  const name = await ctx.runQuery(components.authUsername.public.getUsername, { userId });
  return name ?? "";
}

/**
 * For queries: the signed-in user and Team row (null until the Team's first
 * write), or null when signed out or not activated. Queries return null rather
 * than throwing when signed out, so live pages don't break the moment a
 * session ends.
 */
export async function getTeamIfSignedIn(
  ctx: QueryCtx,
): Promise<{ userId: Id<"users">; team: Doc<"teams"> | null } | null> {
  const userId = await getActivatedUserId(ctx);
  if (userId === null) return null;
  const team = await ctx.db
    .query("teams")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .unique();
  return { userId, team };
}

/** The signed-in Team's row, created with the defaults on the Team's first write. */
export async function requireTeam(ctx: MutationCtx): Promise<Doc<"teams">> {
  return await teamForUser(ctx, await requireUserId(ctx));
}

/** The Team's row for a user id, created if missing. For internal functions called from actions. */
export async function teamForUser(ctx: MutationCtx, userId: Id<"users">): Promise<Doc<"teams">> {
  const team = await ctx.db
    .query("teams")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .unique();
  if (team !== null) return team;
  const teamId = await ctx.db.insert("teams", {
    userId,
    name: await teamNameOf(ctx, userId),
    monthlyAiLimit: DEFAULT_MONTHLY_AI_LIMIT,
  });
  return (await ctx.db.get("teams", teamId))!;
}

/** "YYYY-MM" for a time in UTC. The AI budget resets at the start of each UTC month. */
export function monthOf(time: number): string {
  return new Date(time).toISOString().slice(0, 7);
}

export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
