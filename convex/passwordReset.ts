// Forgot password: a Team that can't sign in asks for a code by its team name,
// the code is emailed to the account's address, and the code plus a new
// password sets the password and signs out every session of the account.
//
// Neither step tells a caller whether a team name exists: asking always
// answers "sent", and a wrong team name fails like a wrong code. Codes work for
// 30 minutes and 5 wrong tries; only their SHA-256 is stored.
import { mutation, type MutationCtx } from "./_generated/server";
import { components, internal } from "./_generated/api";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { generateKey, hashKey } from "./lib/keys";

/** How long a reset code works. */
export const RESET_CODE_TTL_MS = 30 * MINUTE;

/** Wrong codes allowed per code. At the limit the code is deleted and a new one is needed. */
export const MAX_RESET_ATTEMPTS = 5;

/** Convex Auth's minimum password length (DEFAULT_MIN_PASSWORD_LENGTH), as at registration. */
const MINIMUM_PASSWORD_LENGTH = 10;

const MAX_TEAM_NAME_LENGTH = 200;

const limiter = new RateLimiter(components.rateLimiter, {
  // Per team name, whether or not it exists, so a mailbox can't be flooded and
  // the limit doesn't reveal which names exist: 3 at once, then one every 20 minutes
  resetEmailPerTeam: { kind: "token bucket", rate: 3, period: HOUR, capacity: 3 },
  // For everyone, so a script can't send many emails across many team names
  resetEmailOverall: { kind: "token bucket", rate: 60, period: HOUR, capacity: 20 },
});

/** The key for a team name, the way Convex Auth compares names (case and Unicode form ignored). */
function nameKey(teamName: string): string {
  return teamName.trim().normalize("NFC").toLowerCase();
}

async function userForTeamName(ctx: MutationCtx, teamName: string): Promise<Doc<"users"> | null> {
  const userId = await ctx.runQuery(components.authUsername.public.getUserIdByUsername, { username: teamName.trim() });
  if (userId === null) return null;
  const id = ctx.db.normalizeId("users", userId);
  return id === null ? null : await ctx.db.get("users", id);
}

async function codeRow(ctx: MutationCtx, userId: Id<"users">): Promise<Doc<"passwordResetCodes"> | null> {
  return await ctx.db
    .query("passwordResetCodes")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .unique();
}

/* ---------- Asking for a code ---------- */

/**
 * Email a password reset code to the address of the account with this team
 * name. Answers "sent" whether or not the team exists or has an address; only
 * the rate limit is reported. A new code replaces any earlier one.
 */
export const requestCode = mutation({
  args: { teamName: v.string() },
  returns: v.union(
    v.object({ status: v.literal("sent") }),
    v.object({
      status: v.literal("error"),
      userError: v.union(
        v.object({ error: v.literal("MISSING_TEAM_NAME") }),
        v.object({ error: v.literal("RATE_LIMITED"), retryAfterMs: v.number() }),
      ),
    }),
  ),
  handler: async (ctx, { teamName }) => {
    const name = teamName.trim();
    if (name === "" || name.length > MAX_TEAM_NAME_LENGTH) {
      return { status: "error" as const, userError: { error: "MISSING_TEAM_NAME" as const } };
    }
    // The per-name check comes first and doesn't depend on whether the team exists
    const perTeam = await limiter.limit(ctx, "resetEmailPerTeam", { key: nameKey(name) });
    if (!perTeam.ok) {
      return { status: "error" as const, userError: { error: "RATE_LIMITED" as const, retryAfterMs: perTeam.retryAfter } };
    }
    const overall = await limiter.limit(ctx, "resetEmailOverall");
    if (!overall.ok) {
      return { status: "error" as const, userError: { error: "RATE_LIMITED" as const, retryAfterMs: overall.retryAfter } };
    }

    const user = await userForTeamName(ctx, name);
    if (user === null || user.email === undefined) return { status: "sent" as const };

    const code = generateKey();
    const fields = { userId: user._id, codeHash: await hashKey(code), expiresAt: Date.now() + RESET_CODE_TTL_MS, failedAttempts: 0 };
    const existing = await codeRow(ctx, user._id);
    if (existing === null) await ctx.db.insert("passwordResetCodes", fields);
    else await ctx.db.replace("passwordResetCodes", existing._id, fields);

    const storedName = await ctx.runQuery(components.authUsername.public.getUsername, { userId: user._id });
    await ctx.scheduler.runAfter(0, internal.activationEmail.sendPasswordResetCode, {
      to: user.email,
      teamName: storedName ?? name,
      code,
    });
    return { status: "sent" as const };
  },
});

/* ---------- Setting the new password ---------- */

/**
 * Set a new password with the emailed code. Case, spaces and dashes in the
 * code don't matter. On success every session of the account is signed out
 * (sign in again with the new password), and an account that wasn't activated
 * yet is activated: the code proves the email address, like an activation key.
 */
export const resetPassword = mutation({
  args: { teamName: v.string(), code: v.string(), newPassword: v.string() },
  returns: v.union(
    v.object({ status: v.literal("reset") }),
    v.object({
      status: v.literal("error"),
      userError: v.union(
        // Wrong, expired or used up, or no such team (deliberately the same): ask for a new code
        v.object({ error: v.literal("INVALID_CODE") }),
        // The new password, as at registration. The code still works.
        v.object({ error: v.literal("PASSWORD_TOO_SHORT"), minimumLength: v.number() }),
        v.object({ error: v.literal("PASSWORD_TOO_LONG"), maximumLength: v.number() }),
        v.object({ error: v.literal("PASSWORD_HAS_SURROUNDING_WHITESPACE") }),
        v.object({ error: v.literal("PASSWORD_TOO_COMMON") }),
      ),
    }),
  ),
  handler: async (ctx, { teamName, code, newPassword }) => {
    const invalid = { status: "error" as const, userError: { error: "INVALID_CODE" as const } };
    const user = await userForTeamName(ctx, teamName);
    if (user === null) return invalid;
    const row = await codeRow(ctx, user._id);
    if (row === null) return invalid;
    if (row.expiresAt <= Date.now()) {
      await ctx.db.delete("passwordResetCodes", row._id);
      return invalid;
    }
    if ((await hashKey(code)) !== row.codeHash) {
      const failedAttempts = row.failedAttempts + 1;
      if (failedAttempts >= MAX_RESET_ATTEMPTS) await ctx.db.delete("passwordResetCodes", row._id);
      else await ctx.db.patch("passwordResetCodes", row._id, { failedAttempts });
      return invalid;
    }

    // The code was just checked against the account's email address: that is
    // the proof this password-setting function requires of its callers.
    const set = await ctx.runMutation(components.authPassword.public._internal_dangerous_setPassword, {
      userId: user._id,
      password: newPassword,
      minimumLength: MINIMUM_PASSWORD_LENGTH,
    });
    if (!set.success) return { status: "error" as const, userError: set.userError };

    await ctx.db.delete("passwordResetCodes", row._id);
    // Sign out everywhere: whoever knew the old password can't stay signed in
    const sessions = await ctx.runQuery(components.auth.public.listSessions, { userId: user._id });
    if (sessions.length > 0) {
      await ctx.runMutation(components.auth.public.revokeSessions, { sessionIds: sessions.map((s) => s.sessionId) });
    }
    if (user.activated !== true) {
      await ctx.db.patch("users", user._id, { activated: true });
      const key = await ctx.db
        .query("activationKeys")
        .withIndex("by_userId", (q) => q.eq("userId", user._id))
        .unique();
      if (key !== null) await ctx.db.delete("activationKeys", key._id);
    }
    return { status: "reset" as const };
  },
});
