// Account email addresses and activation.
//
// Every account (one per Team) has an email address. Registering checks that no
// other account has the address, creates the account and signs it in, then
// emails it an activation key. Until the key is entered, the account can't use
// FormWork: every other public function treats it as signed out (queries return
// null, mutations throw NOT_ACTIVATED). See lib/team.ts.
import { internalMutation, mutation, type MutationCtx } from "./_generated/server";
import { api, components, internal } from "./_generated/api";
import { v, type Infer } from "convex/values";
import type { SignUpResult } from "@convex-dev/auth/methods/username-password/server";
import type { Doc, Id } from "./_generated/dataModel";
import { getAuthUserId } from "@convex-dev/auth/server";
import { HOUR, RateLimiter } from "@convex-dev/rate-limiter";
import { notSignedIn, teamNameOf } from "./lib/team";
import { generateKey, hashKey } from "./lib/keys";

/** The email address of the accounts made before accounts had one. */
export const EXISTING_ACCOUNT_EMAIL = "erik.orlowski@gmail.com";

/** How long an activation key works. */
export const ACTIVATION_KEY_TTL_MS = 24 * HOUR;

/** Wrong keys allowed per key. After that, a new key has to be sent. */
export const MAX_FAILED_ATTEMPTS = 5;

const MAX_EMAIL_LENGTH = 254;

/**
 * Activation emails per account, so a signed-in tab (or a script) can't flood
 * a mailbox: up to 3 at once, then about one every 20 minutes.
 */
const activationEmailLimiter = new RateLimiter(components.rateLimiter, {
  activationEmail: { kind: "token bucket", rate: 3, period: HOUR, capacity: 3 },
});

/* ---------- Email addresses ---------- */

/** The form used for the duplicate check: trimmed, NFC normalized, lowercased. */
export function normalizeEmail(email: string): string {
  return email.trim().normalize("NFC").toLowerCase();
}

/** True when `email` (already trimmed) looks like an email address. */
export function isValidEmail(email: string): boolean {
  return email.length <= MAX_EMAIL_LENGTH && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function accountWithEmail(ctx: MutationCtx, normalizedEmail: string): Promise<Doc<"users"> | null> {
  // `first`, not `unique`: the accounts from before emails share one address
  return await ctx.db
    .query("users")
    .withIndex("by_normalizedEmail", (q) => q.eq("normalizedEmail", normalizedEmail))
    .first();
}

/* ---------- Activation keys ---------- */

async function keyRow(ctx: MutationCtx, userId: Id<"users">): Promise<Doc<"activationKeys"> | null> {
  return await ctx.db
    .query("activationKeys")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .unique();
}

/**
 * Replace the account's key with a new one and email it. Takes a token from
 * the account's email limit; returns the wait when there is none.
 */
async function sendNewKey(
  ctx: MutationCtx,
  userId: Id<"users">,
  email: string,
): Promise<{ ok: true } | { ok: false; retryAfterMs: number }> {
  const limit = await activationEmailLimiter.limit(ctx, "activationEmail", { key: userId });
  if (!limit.ok) return { ok: false, retryAfterMs: limit.retryAfter };

  const key = generateKey();
  const fields = {
    userId,
    keyHash: await hashKey(key),
    expiresAt: Date.now() + ACTIVATION_KEY_TTL_MS,
    failedAttempts: 0,
  };
  const existing = await keyRow(ctx, userId);
  if (existing === null) {
    await ctx.db.insert("activationKeys", fields);
  } else {
    await ctx.db.replace("activationKeys", existing._id, fields);
  }
  await ctx.scheduler.runAfter(0, internal.activationEmail.send, {
    to: email,
    teamName: await teamNameOf(ctx, userId),
    key,
  });
  return { ok: true };
}

/** The signed-in account, or throws NOT_SIGNED_IN. */
async function requireAccount(ctx: MutationCtx): Promise<Doc<"users">> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) throw notSignedIn();
  const user = await ctx.db.get("users", userId);
  if (user === null) throw notSignedIn();
  return user;
}

/* ---------- Registering ---------- */

const tokenBundle = v.object({
  accessToken: v.string(),
  refreshToken: v.string(),
  refreshTokenExpiresAt: v.number(),
  userId: v.string(),
});

const registerUserError = v.union(
  v.object({ error: v.literal("INVALID_EMAIL") }),
  v.object({ error: v.literal("EMAIL_TAKEN") }),
  // From Convex Auth's username-password sign-up
  v.object({ error: v.literal("USERNAME_TOO_SHORT"), minimumLength: v.number() }),
  v.object({ error: v.literal("USERNAME_TOO_LONG"), maximumLength: v.number() }),
  v.object({ error: v.literal("USERNAME_HAS_SURROUNDING_WHITESPACE") }),
  v.object({ error: v.literal("USERNAME_HAS_INVALID_CHARACTERS") }),
  v.object({ error: v.literal("USERNAME_TAKEN") }),
  v.object({ error: v.literal("PASSWORD_TOO_SHORT"), minimumLength: v.number() }),
  v.object({ error: v.literal("PASSWORD_TOO_LONG"), maximumLength: v.number() }),
  v.object({ error: v.literal("PASSWORD_HAS_SURROUNDING_WHITESPACE") }),
  v.object({ error: v.literal("PASSWORD_TOO_COMMON") }),
);

const registerResult = v.union(
  v.object({ status: v.literal("complete"), tokens: tokenBundle }),
  v.object({ status: v.literal("error"), userError: registerUserError }),
);

/**
 * Register a Team: the team name and password as before, plus an email address
 * that no other account has. On success the account is signed in but not
 * activated, and an activation key is on its way to the address. Same result
 * shape as Convex Auth's sign-up: the client adopts `tokens` with the auth
 * client's `setSession`.
 */
export const register = mutation({
  args: { teamName: v.string(), password: v.string(), email: v.string() },
  returns: registerResult,
  handler: async (ctx, args): Promise<Infer<typeof registerResult>> => {
    const email = args.email.trim();
    if (!isValidEmail(email)) return { status: "error" as const, userError: { error: "INVALID_EMAIL" as const } };
    const normalizedEmail = normalizeEmail(email);
    if ((await accountWithEmail(ctx, normalizedEmail)) !== null) {
      return { status: "error" as const, userError: { error: "EMAIL_TAKEN" as const } };
    }

    // Checks the team name and password, then creates the account and its
    // session. All in this transaction, so a failure below undoes it.
    const result: SignUpResult = await ctx.runMutation(
      api.auth.signUpWithUsernamePassword,
      { username: args.teamName, password: args.password },
    );
    if (result.status !== "complete") return result;

    const userId = result.tokens.userId as Id<"users">;
    await ctx.db.patch("users", userId, { email, normalizedEmail, activated: false });
    const sent = await sendNewKey(ctx, userId, email);
    // A new account has a full email limit
    if (!sent.ok) throw new Error("Unexpected: a new account is out of activation emails");
    return result;
  },
});

/* ---------- Activating ---------- */

/**
 * Activate the signed-in account with the key sent to its email address. Case,
 * spaces and dashes in the key don't matter. Activating an account that is
 * already activated succeeds.
 */
export const activate = mutation({
  args: { key: v.string() },
  returns: v.union(
    v.object({ status: v.literal("activated") }),
    v.object({
      status: v.literal("error"),
      userError: v.union(
        // Wrong key; `attemptsLeft` more before a new key is needed
        v.object({ error: v.literal("INCORRECT_KEY"), attemptsLeft: v.number() }),
        // Too many wrong keys, or the key is too old: send a new one
        v.object({ error: v.literal("TOO_MANY_ATTEMPTS") }),
        v.object({ error: v.literal("KEY_EXPIRED") }),
        // No key was sent (an account made without an email address): set one with changeEmail
        v.object({ error: v.literal("NO_KEY") }),
      ),
    }),
  ),
  handler: async (ctx, { key }) => {
    const user = await requireAccount(ctx);
    if (user.activated === true) return { status: "activated" as const };
    const row = await keyRow(ctx, user._id);
    if (row === null) return { status: "error" as const, userError: { error: "NO_KEY" as const } };
    if (row.failedAttempts >= MAX_FAILED_ATTEMPTS) {
      return { status: "error" as const, userError: { error: "TOO_MANY_ATTEMPTS" as const } };
    }
    if (row.expiresAt <= Date.now()) return { status: "error" as const, userError: { error: "KEY_EXPIRED" as const } };
    if ((await hashKey(key)) !== row.keyHash) {
      const failedAttempts = row.failedAttempts + 1;
      await ctx.db.patch("activationKeys", row._id, { failedAttempts });
      return failedAttempts >= MAX_FAILED_ATTEMPTS
        ? { status: "error" as const, userError: { error: "TOO_MANY_ATTEMPTS" as const } }
        : {
            status: "error" as const,
            userError: { error: "INCORRECT_KEY" as const, attemptsLeft: MAX_FAILED_ATTEMPTS - failedAttempts },
          };
    }
    await ctx.db.delete("activationKeys", row._id);
    await ctx.db.patch("users", user._id, { activated: true });
    return { status: "activated" as const };
  },
});

const sendResult = v.union(
  v.object({ status: v.literal("sent"), email: v.string() }),
  v.object({
    status: v.literal("error"),
    userError: v.union(
      v.object({ error: v.literal("ALREADY_ACTIVATED") }),
      v.object({ error: v.literal("NO_EMAIL") }),
      v.object({ error: v.literal("INVALID_EMAIL") }),
      v.object({ error: v.literal("EMAIL_TAKEN") }),
      v.object({ error: v.literal("RATE_LIMITED"), retryAfterMs: v.number() }),
    ),
  }),
);

/** Send the signed-in account a new activation key. The old key stops working. */
export const resendActivationKey = mutation({
  args: {},
  returns: sendResult,
  handler: async (ctx) => {
    const user = await requireAccount(ctx);
    if (user.activated === true) return { status: "error" as const, userError: { error: "ALREADY_ACTIVATED" as const } };
    if (user.email === undefined) return { status: "error" as const, userError: { error: "NO_EMAIL" as const } };
    const sent = await sendNewKey(ctx, user._id, user.email);
    if (!sent.ok) {
      return { status: "error" as const, userError: { error: "RATE_LIMITED" as const, retryAfterMs: sent.retryAfterMs } };
    }
    return { status: "sent" as const, email: user.email };
  },
});

/**
 * Change the email address of the signed-in account before it is activated
 * (for a typo at registration), and send a new key there. The address is
 * checked for duplicates like at registration.
 */
export const changeEmail = mutation({
  args: { email: v.string() },
  returns: sendResult,
  handler: async (ctx, args) => {
    const user = await requireAccount(ctx);
    if (user.activated === true) return { status: "error" as const, userError: { error: "ALREADY_ACTIVATED" as const } };
    const email = args.email.trim();
    if (!isValidEmail(email)) return { status: "error" as const, userError: { error: "INVALID_EMAIL" as const } };
    const normalizedEmail = normalizeEmail(email);
    const owner = await accountWithEmail(ctx, normalizedEmail);
    if (owner !== null && owner._id !== user._id) {
      return { status: "error" as const, userError: { error: "EMAIL_TAKEN" as const } };
    }
    // Send first: when rate limited, the address stays as it was
    const sent = await sendNewKey(ctx, user._id, email);
    if (!sent.ok) {
      return { status: "error" as const, userError: { error: "RATE_LIMITED" as const, retryAfterMs: sent.retryAfterMs } };
    }
    await ctx.db.patch("users", user._id, { email, normalizedEmail });
    return { status: "sent" as const, email };
  },
});

/* ---------- Accounts from before email addresses ---------- */

/**
 * Give the accounts made before email addresses existed the address
 * EXISTING_ACCOUNT_EMAIL, activated. Run once after deploying:
 * `npx convex run accounts:backfillExistingAccounts` (add `--prod` for
 * production). Safe to run again; continues itself in batches of 100.
 */
export const backfillExistingAccounts = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  returns: v.object({ updated: v.number(), done: v.boolean() }),
  handler: async (ctx, { cursor }) => {
    const page = await ctx.db
      .query("users")
      .withIndex("by_normalizedEmail", (q) => q.eq("normalizedEmail", undefined))
      .paginate({ numItems: 100, cursor: cursor ?? null });
    let updated = 0;
    for (const user of page.page) {
      // `activated` is set on every account made since emails existed, so it
      // tells the older accounts apart from one registered without an address.
      if (user.activated !== undefined) continue;
      await ctx.db.patch("users", user._id, {
        email: EXISTING_ACCOUNT_EMAIL,
        normalizedEmail: normalizeEmail(EXISTING_ACCOUNT_EMAIL),
        activated: true,
      });
      updated++;
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.accounts.backfillExistingAccounts, { cursor: page.continueCursor });
    }
    return { updated, done: page.isDone };
  },
});
