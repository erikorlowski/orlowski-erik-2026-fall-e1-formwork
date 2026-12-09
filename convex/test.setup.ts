/// <reference types="vite/client" />
// Shared setup for the backend tests: a convex-test instance with the Convex
// Auth components registered, and a helper that registers (and activates) a
// Team for real.
import { convexTest } from "convex-test";
import authTest from "@convex-dev/auth/test";
import usernameTest from "@convex-dev/auth/components/username/test";
import passwordTest from "@convex-dev/auth/components/password/test";
import { register as registerRateLimiter } from "@convex-dev/rate-limiter/test";
import schema from "./schema";
import { seal } from "./lib/secretBox";
import { teamForUser } from "./lib/team";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

export const modules = import.meta.glob("./**/*.ts");

export const PASSWORD = "correct horse battery staple";

export function setup() {
  const t = convexTest(schema, modules);
  authTest.registerCore(t);
  usernameTest.registerUsername(t);
  passwordTest.registerPassword(t);
  registerRateLimiter(t, "rateLimiter");
  return t;
}

export type Test = ReturnType<typeof setup>;

/** The email address registerTeam uses for a team name, e.g. "robo-rams@example.com". */
export function emailFor(teamName: string): string {
  return `${teamName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}@example.com`;
}

/**
 * The newest activation key emailed to `email`, read from the scheduled email
 * (scheduled functions don't run in tests unless asked to).
 */
export async function lastActivationKey(t: Test, email: string): Promise<string> {
  const scheduled = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
  const sends = scheduled.filter(
    (job) => job.name.includes("activationEmail") && "key" in (job.args[0] as object) && (job.args[0] as { to: string }).to === email,
  );
  if (sends.length === 0) throw new Error(`No activation email was sent to ${email}`);
  return (sends[sends.length - 1].args[0] as { key: string }).key;
}

/** The newest password reset code emailed to `email` (see lastActivationKey), or null when none was. */
export async function lastResetCode(t: Test, email: string): Promise<string | null> {
  const scheduled = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
  const sends = scheduled.filter(
    (job) => job.name.includes("sendPasswordResetCode") && (job.args[0] as { to: string }).to === email,
  );
  return sends.length === 0 ? null : (sends[sends.length - 1].args[0] as { code: string }).code;
}

/**
 * Registers a Team with an email address and returns a client signed in as it,
 * plus its ids and tokens. Activates the account with the emailed key unless
 * `activate` is false.
 */
export async function registerTeam(
  t: Test,
  teamName: string,
  { email = emailFor(teamName), activate = true }: { email?: string; activate?: boolean } = {},
) {
  const result = await t.mutation(api.accounts.register, { teamName, password: PASSWORD, email });
  if (result.status !== "complete") {
    throw new Error(`Sign-up failed: ${JSON.stringify(result.userError)}`);
  }
  const tokens = result.tokens;
  const as = t.withIdentity(authTest.sessionIdentity(tokens));
  if (activate) {
    const activated = await as.mutation(api.accounts.activate, { key: await lastActivationKey(t, email) });
    if (activated.status !== "activated") throw new Error(`Activation failed: ${JSON.stringify(activated)}`);
  }
  return { as, userId: tokens.userId as Id<"users">, tokens, email };
}

/** The Anthropic API key giveTeamApiKey saves (the model is mocked, so it's never sent anywhere). */
export const TEST_TEAM_API_KEY = "sk-ant-api03-TESTKEY_abcdefghijklmnopqrstuvwxyz0123456789";

/** Saves an Anthropic API key for the user's Team directly, as teamApiKey.save does after Anthropic accepts it. */
export async function giveTeamApiKey(t: Test, userId: Id<"users">, apiKey = TEST_TEAM_API_KEY) {
  const secret = process.env.TEAM_API_KEY_SECRET;
  if (!secret) throw new Error("TEAM_API_KEY_SECRET isn't set for tests");
  await t.run(async (ctx) => {
    const team = await teamForUser(ctx, userId);
    const sealed = await seal(secret, apiKey, team._id);
    await ctx.db.insert("teamApiKeys", { teamId: team._id, ...sealed, savedAt: Date.now() });
  });
}

/** registerTeam, plus a saved Anthropic API key so the Team can use AI. */
export async function registerTeamWithApiKey(t: Test, teamName: string) {
  const team = await registerTeam(t, teamName);
  await giveTeamApiKey(t, team.userId);
  return team;
}
