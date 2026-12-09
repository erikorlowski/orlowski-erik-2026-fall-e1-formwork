// Tests for account email addresses and activation (accounts.ts).
import { afterEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import { setup, registerTeam, lastActivationKey, PASSWORD } from "./test.setup";
import { EXISTING_ACCOUNT_EMAIL, MAX_FAILED_ATTEMPTS } from "./accounts";
import type { Id } from "./_generated/dataModel";

// Gmail is never contacted in tests
const mail = vi.hoisted(() => {
  const sendMail = vi.fn(async (_message: any) => ({ messageId: "test" }));
  return { sendMail, createTransport: vi.fn((_options: unknown) => ({ sendMail })) };
});
vi.mock("nodemailer", () => ({ default: { createTransport: mail.createTransport } }));

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

const MONTH = "2026-12";

describe("registering with an email address", () => {
  test("stores the address on the account, not activated, and emails a key", async () => {
    const t = setup();
    const { as, userId } = await registerTeam(t, "Robo Rams", { email: "  Coach@Example.com ", activate: false });
    const user = await t.run((ctx) => ctx.db.get("users", userId));
    expect(user).toMatchObject({ email: "Coach@Example.com", normalizedEmail: "coach@example.com", activated: false });
    expect(await as.query(api.teams.current, {})).toEqual({
      name: "Robo Rams",
      monthlyAiLimit: 200,
      email: "Coach@Example.com",
      activated: false,
    });
    const key = await lastActivationKey(t, "Coach@Example.com");
    expect(key).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    // Only the hash is stored
    const rows = await t.run((ctx) => ctx.db.query("activationKeys").collect());
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(key.replace("-", ""));
  });

  test("refuses an address another account has, in any case, and creates nothing", async () => {
    const t = setup();
    await registerTeam(t, "Robo Rams", { email: "coach@example.com" });
    const again = await t.mutation(api.accounts.register, {
      teamName: "Gear Heads",
      password: PASSWORD,
      email: " COACH@example.com",
    });
    expect(again).toEqual({ status: "error", userError: { error: "EMAIL_TAKEN" } });
    expect(await t.run((ctx) => ctx.db.query("users").collect())).toHaveLength(1);
    // The team name is still free
    await registerTeam(t, "Gear Heads");
  });

  test("an address waiting for activation is taken too", async () => {
    const t = setup();
    await registerTeam(t, "Robo Rams", { email: "coach@example.com", activate: false });
    const again = await t.mutation(api.accounts.register, { teamName: "Gear Heads", password: PASSWORD, email: "coach@example.com" });
    expect(again).toMatchObject({ status: "error", userError: { error: "EMAIL_TAKEN" } });
  });

  test("refuses an invalid address", async () => {
    const t = setup();
    for (const email of ["", "coach", "coach@example", "co ach@example.com", `${"a".repeat(250)}@example.com`]) {
      const result = await t.mutation(api.accounts.register, { teamName: "Robo Rams", password: PASSWORD, email });
      expect(result).toEqual({ status: "error", userError: { error: "INVALID_EMAIL" } });
    }
    expect(await t.run((ctx) => ctx.db.query("users").collect())).toHaveLength(0);
  });

  test("passes on team name and password errors, and sends nothing", async () => {
    const t = setup();
    await registerTeam(t, "Robo Rams");
    const taken = await t.mutation(api.accounts.register, { teamName: "ROBO RAMS", password: PASSWORD, email: "new@example.com" });
    expect(taken).toEqual({ status: "error", userError: { error: "USERNAME_TAKEN" } });
    const short = await t.mutation(api.accounts.register, { teamName: "Gear Heads", password: "short", email: "new@example.com" });
    expect(short).toMatchObject({ status: "error", userError: { error: "PASSWORD_TOO_SHORT" } });
    await expect(lastActivationKey(t, "new@example.com")).rejects.toThrow(/No activation email/);
  });
});

describe("before activation", () => {
  test("the account can do nothing but activate", async () => {
    const t = setup();
    const { as } = await registerTeam(t, "Robo Rams", { activate: false });
    expect(await as.query(api.computers.list, {})).toBeNull();
    expect(await as.query(api.catalog.get, {})).toBeNull();
    expect(await as.query(api.aiUsage.current, { month: MONTH })).toBeNull();
    await expect(as.mutation(api.computers.create, { name: "Pit Laptop", folderName: "2026-robot" })).rejects.toThrow(
      /NOT_ACTIVATED/,
    );
    const ask = await as.action(api.ai.askAI, {
      question: "How do I zero my swerve modules?",
      openFile: null,
      otherFiles: [],
    });
    expect(ask).toEqual({ status: "error", message: "Activate your account to use AI.", budget: null });
  });

  test("signing in again keeps it unactivated", async () => {
    const t = setup();
    await registerTeam(t, "Robo Rams", { activate: false });
    const signIn = await t.mutation(api.auth.signInWithUsernamePassword, { username: "Robo Rams", password: PASSWORD });
    expect(signIn.status).toBe("complete");
  });
});

describe("activating", () => {
  test("the emailed key activates the account, ignoring case, spaces and dashes", async () => {
    const t = setup();
    const { as, email } = await registerTeam(t, "Robo Rams", { activate: false });
    const key = await lastActivationKey(t, email);
    const typed = ` ${key.replace("-", "").toLowerCase()} `;
    expect(await as.mutation(api.accounts.activate, { key: typed })).toEqual({ status: "activated" });
    expect(await as.query(api.teams.current, {})).toMatchObject({ activated: true });
    expect(await as.query(api.computers.list, {})).toEqual([]);
    expect(await t.run((ctx) => ctx.db.query("activationKeys").collect())).toHaveLength(0);
    // Again: still activated
    expect(await as.mutation(api.accounts.activate, { key: "anything" })).toEqual({ status: "activated" });
  });

  test("a wrong key counts down, then the key stops working", async () => {
    const t = setup();
    const { as, email } = await registerTeam(t, "Robo Rams", { activate: false });
    const key = await lastActivationKey(t, email);
    for (let i = 1; i < MAX_FAILED_ATTEMPTS; i++) {
      expect(await as.mutation(api.accounts.activate, { key: "AAAA-AAAA" })).toEqual({
        status: "error",
        userError: { error: "INCORRECT_KEY", attemptsLeft: MAX_FAILED_ATTEMPTS - i },
      });
    }
    expect(await as.mutation(api.accounts.activate, { key: "AAAA-AAAA" })).toEqual({
      status: "error",
      userError: { error: "TOO_MANY_ATTEMPTS" },
    });
    expect(await as.mutation(api.accounts.activate, { key })).toEqual({
      status: "error",
      userError: { error: "TOO_MANY_ATTEMPTS" },
    });
    // A new key works
    expect(await as.mutation(api.accounts.resendActivationKey, {})).toEqual({ status: "sent", email });
    expect(await as.mutation(api.accounts.activate, { key: await lastActivationKey(t, email) })).toEqual({
      status: "activated",
    });
  });

  test("a key works for 24 hours", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-07T12:00:00Z"));
    const t = setup();
    const { as, email } = await registerTeam(t, "Robo Rams", { activate: false });
    const key = await lastActivationKey(t, email);
    vi.setSystemTime(new Date("2026-12-08T12:00:00Z"));
    expect(await as.mutation(api.accounts.activate, { key })).toEqual({
      status: "error",
      userError: { error: "KEY_EXPIRED" },
    });
  });

  test("resending replaces the old key", async () => {
    const t = setup();
    const { as, email } = await registerTeam(t, "Robo Rams", { activate: false });
    const oldKey = await lastActivationKey(t, email);
    await as.mutation(api.accounts.resendActivationKey, {});
    const newKey = await lastActivationKey(t, email);
    expect(newKey).not.toBe(oldKey);
    expect(await as.mutation(api.accounts.activate, { key: oldKey })).toMatchObject({
      userError: { error: "INCORRECT_KEY" },
    });
    expect(await as.mutation(api.accounts.activate, { key: newKey })).toEqual({ status: "activated" });
  });

  test("emails are rate limited per account", async () => {
    const t = setup();
    const { as } = await registerTeam(t, "Robo Rams", { activate: false });
    // Registering used one of three
    expect(await as.mutation(api.accounts.resendActivationKey, {})).toMatchObject({ status: "sent" });
    expect(await as.mutation(api.accounts.resendActivationKey, {})).toMatchObject({ status: "sent" });
    expect(await as.mutation(api.accounts.resendActivationKey, {})).toMatchObject({
      status: "error",
      userError: { error: "RATE_LIMITED" },
    });
  });

  test("one account's key doesn't activate another", async () => {
    const t = setup();
    const robo = await registerTeam(t, "Robo Rams", { activate: false });
    const gear = await registerTeam(t, "Gear Heads", { activate: false });
    const roboKey = await lastActivationKey(t, robo.email);
    expect(await gear.as.mutation(api.accounts.activate, { key: roboKey })).toMatchObject({
      userError: { error: "INCORRECT_KEY" },
    });
  });

  test("signed out, activation functions refuse", async () => {
    const t = setup();
    await expect(t.mutation(api.accounts.activate, { key: "AAAA-AAAA" })).rejects.toThrow(/NOT_SIGNED_IN/);
    await expect(t.mutation(api.accounts.resendActivationKey, {})).rejects.toThrow(/NOT_SIGNED_IN/);
    await expect(t.mutation(api.accounts.changeEmail, { email: "a@example.com" })).rejects.toThrow(/NOT_SIGNED_IN/);
  });

  test("activated accounts can't resend or change their address", async () => {
    const t = setup();
    const { as } = await registerTeam(t, "Robo Rams");
    const already = { status: "error", userError: { error: "ALREADY_ACTIVATED" } };
    expect(await as.mutation(api.accounts.resendActivationKey, {})).toEqual(already);
    expect(await as.mutation(api.accounts.changeEmail, { email: "new@example.com" })).toEqual(already);
  });
});

describe("changing the address before activation", () => {
  test("sends a new key to the new address, checked for duplicates", async () => {
    const t = setup();
    await registerTeam(t, "Gear Heads", { email: "gear@example.com" });
    const { as, userId } = await registerTeam(t, "Robo Rams", { email: "coahc@example.com", activate: false });
    const oldKey = await lastActivationKey(t, "coahc@example.com");

    expect(await as.mutation(api.accounts.changeEmail, { email: "GEAR@example.com" })).toEqual({
      status: "error",
      userError: { error: "EMAIL_TAKEN" },
    });
    expect(await as.mutation(api.accounts.changeEmail, { email: "nope" })).toMatchObject({
      userError: { error: "INVALID_EMAIL" },
    });
    expect(await as.mutation(api.accounts.changeEmail, { email: "coach@example.com" })).toEqual({
      status: "sent",
      email: "coach@example.com",
    });
    expect(await t.run((ctx) => ctx.db.get("users", userId))).toMatchObject({
      email: "coach@example.com",
      normalizedEmail: "coach@example.com",
    });
    expect(await as.mutation(api.accounts.activate, { key: oldKey })).toMatchObject({
      userError: { error: "INCORRECT_KEY" },
    });
    expect(await as.mutation(api.accounts.activate, { key: await lastActivationKey(t, "coach@example.com") })).toEqual({
      status: "activated",
    });
  });

  test("rate limited: the address stays as it was", async () => {
    const t = setup();
    const { as, userId } = await registerTeam(t, "Robo Rams", { email: "one@example.com", activate: false });
    await as.mutation(api.accounts.resendActivationKey, {});
    await as.mutation(api.accounts.resendActivationKey, {});
    expect(await as.mutation(api.accounts.changeEmail, { email: "two@example.com" })).toMatchObject({
      userError: { error: "RATE_LIMITED" },
    });
    expect(await t.run((ctx) => ctx.db.get("users", userId))).toMatchObject({ email: "one@example.com" });
  });

  test("an account made by Convex Auth's sign-up alone sets its address this way", async () => {
    const t = setup();
    const result = await t.mutation(api.auth.signUpWithUsernamePassword, { username: "Robo Rams", password: PASSWORD });
    if (result.status !== "complete") throw new Error("Sign-up failed");
    const { as } = await signedInAs(t, result.tokens);
    expect(await as.query(api.teams.current, {})).toMatchObject({ email: null, activated: false });
    expect(await as.mutation(api.accounts.resendActivationKey, {})).toEqual({
      status: "error",
      userError: { error: "NO_EMAIL" },
    });
    expect(await as.mutation(api.accounts.activate, { key: "AAAA-AAAA" })).toEqual({
      status: "error",
      userError: { error: "NO_KEY" },
    });
    await as.mutation(api.accounts.changeEmail, { email: "coach@example.com" });
    expect(await as.mutation(api.accounts.activate, { key: await lastActivationKey(t, "coach@example.com") })).toEqual({
      status: "activated",
    });
  });
});

describe("accounts from before email addresses", () => {
  test("the backfill gives them the owner's address, activated, and leaves newer accounts alone", async () => {
    const t = setup();
    const older = await t.run(async (ctx) => {
      const ids: Id<"users">[] = [];
      for (let i = 0; i < 3; i++) ids.push(await ctx.db.insert("users", {}));
      return ids;
    });
    const newer = await registerTeam(t, "Robo Rams", { activate: false });
    const signUpOnly = await t.mutation(api.auth.signUpWithUsernamePassword, { username: "Gear Heads", password: PASSWORD });
    if (signUpOnly.status !== "complete") throw new Error("Sign-up failed");

    expect(await t.mutation(internal.accounts.backfillExistingAccounts, {})).toEqual({ updated: 3, done: true });
    for (const id of older) {
      expect(await t.run((ctx) => ctx.db.get("users", id))).toMatchObject({
        email: EXISTING_ACCOUNT_EMAIL,
        normalizedEmail: EXISTING_ACCOUNT_EMAIL,
        activated: true,
      });
    }
    expect(await t.run((ctx) => ctx.db.get("users", newer.userId))).toMatchObject({ activated: false });
    expect(await t.run((ctx) => ctx.db.get("users", signUpOnly.tokens.userId as Id<"users">))).toEqual(
      expect.objectContaining({ activated: false }),
    );
    // Running again changes nothing
    expect(await t.mutation(internal.accounts.backfillExistingAccounts, {})).toEqual({ updated: 0, done: true });

    // Its address is now taken for new accounts
    const taken = await t.mutation(api.accounts.register, {
      teamName: "Bolt Bots",
      password: PASSWORD,
      email: EXISTING_ACCOUNT_EMAIL.toUpperCase(),
    });
    expect(taken).toMatchObject({ userError: { error: "EMAIL_TAKEN" } });
  });

  test("before the backfill they can't use FormWork", async () => {
    const t = setup();
    const { as, userId } = await registerTeam(t, "Robo Rams");
    await t.run((ctx) => ctx.db.replace("users", userId, {}));
    await expect(as.mutation(api.computers.create, { name: "x", folderName: "y" })).rejects.toThrow(/NOT_ACTIVATED/);
    await t.mutation(internal.accounts.backfillExistingAccounts, {});
    await as.mutation(api.computers.create, { name: "x", folderName: "y" });
  });
});

describe("the activation email", () => {
  test("goes from the Gmail account when it's set up", async () => {
    const t = setup();
    vi.stubEnv("GMAIL_ADDRESS", "coach.formwork@gmail.com");
    vi.stubEnv("GMAIL_APP_PASSWORD", "abcd efgh ijkl mnop");
    try {
      await t.action(internal.activationEmail.send, { to: "team@example.com", teamName: "Robo Rams", key: "K7RM-4QXP" });
    } finally {
      vi.unstubAllEnvs();
    }
    expect(mail.createTransport).toHaveBeenCalledWith({
      service: "gmail",
      auth: { user: "coach.formwork@gmail.com", pass: "abcdefghijklmnop" },
    });
    expect(mail.sendMail).toHaveBeenCalledTimes(1);
    const message = mail.sendMail.mock.calls[0][0];
    expect(message).toMatchObject({
      from: { name: "FormWork", address: "coach.formwork@gmail.com" },
      to: "team@example.com",
      subject: "Your FormWork activation key",
    });
    expect(message.text).toContain("K7RM-4QXP");
    expect(message.text).toContain("Robo Rams");
  });

  test("a failed send is logged without the key or the address", async () => {
    const t = setup();
    vi.stubEnv("GMAIL_ADDRESS", "coach.formwork@gmail.com");
    vi.stubEnv("GMAIL_APP_PASSWORD", "abcdefghijklmnop");
    mail.sendMail.mockRejectedValueOnce(Object.assign(new Error("Invalid login"), { code: "EAUTH", responseCode: 535 }));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await t.action(internal.activationEmail.send, { to: "team@example.com", teamName: "Robo Rams", key: "K7RM-4QXP" });
    } finally {
      vi.unstubAllEnvs();
    }
    const logged = error.mock.calls.flat().join(" ");
    expect(logged).toContain("EAUTH");
    expect(logged).not.toContain("K7RM-4QXP");
    expect(logged).not.toContain("team@example.com");
    error.mockRestore();
  });

  test("without Gmail set up, the key goes to the logs", async () => {
    const t = setup();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await t.action(internal.activationEmail.send, { to: "team@example.com", teamName: "Robo Rams", key: "K7RM-4QXP" });
    expect(mail.sendMail).not.toHaveBeenCalled();
    expect(warn.mock.calls.flat().join(" ")).toContain("K7RM-4QXP");
    warn.mockRestore();
  });
});

async function signedInAs(t: ReturnType<typeof setup>, tokens: { accessToken: string; refreshToken: string; userId: string }) {
  const { default: authTest } = await import("@convex-dev/auth/test");
  return { as: t.withIdentity(authTest.sessionIdentity(tokens)) };
}
