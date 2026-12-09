// Tests for Forgot password (passwordReset.ts).
import { afterEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import { setup, registerTeam, lastResetCode, PASSWORD, type Test } from "./test.setup";
import { MAX_RESET_ATTEMPTS, RESET_CODE_TTL_MS } from "./passwordReset";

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

const NEW_PASSWORD = "a brand new team password";

async function signIn(t: Test, username: string, password: string) {
  return await t.mutation(api.auth.signInWithUsernamePassword, { username, password });
}

describe("asking for a code", () => {
  test("emails a code to the team's address; only its hash is stored", async () => {
    const t = setup();
    const { email } = await registerTeam(t, "Robo Rams");
    expect(await t.mutation(api.passwordReset.requestCode, { teamName: " robo RAMS " })).toEqual({ status: "sent" });
    const code = await lastResetCode(t, email);
    expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    const rows = await t.run((ctx) => ctx.db.query("passwordResetCodes").collect());
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(code!.replace("-", ""));
  });

  test("answers the same for a team name that doesn't exist, and emails nothing", async () => {
    const t = setup();
    await registerTeam(t, "Robo Rams");
    expect(await t.mutation(api.passwordReset.requestCode, { teamName: "Nobody Here" })).toEqual({ status: "sent" });
    expect(await t.run((ctx) => ctx.db.query("passwordResetCodes").collect())).toHaveLength(0);
  });

  test("needs a team name", async () => {
    const t = setup();
    expect(await t.mutation(api.passwordReset.requestCode, { teamName: "   " })).toEqual({
      status: "error",
      userError: { error: "MISSING_TEAM_NAME" },
    });
  });

  test("is limited per team name, the same whether or not the team exists", async () => {
    const t = setup();
    await registerTeam(t, "Robo Rams");
    for (const teamName of ["Robo Rams", "Nobody Here"]) {
      for (let i = 0; i < 3; i++) {
        expect(await t.mutation(api.passwordReset.requestCode, { teamName })).toEqual({ status: "sent" });
      }
      expect(await t.mutation(api.passwordReset.requestCode, { teamName })).toMatchObject({
        status: "error",
        userError: { error: "RATE_LIMITED" },
      });
    }
  });

  test("a new code replaces the old one", async () => {
    const t = setup();
    const { email } = await registerTeam(t, "Robo Rams");
    await t.mutation(api.passwordReset.requestCode, { teamName: "Robo Rams" });
    const first = await lastResetCode(t, email);
    await t.mutation(api.passwordReset.requestCode, { teamName: "Robo Rams" });
    const second = await lastResetCode(t, email);
    expect(await t.mutation(api.passwordReset.resetPassword, { teamName: "Robo Rams", code: first!, newPassword: NEW_PASSWORD })).toEqual({
      status: "error",
      userError: { error: "INVALID_CODE" },
    });
    expect(await t.mutation(api.passwordReset.resetPassword, { teamName: "Robo Rams", code: second!, newPassword: NEW_PASSWORD })).toEqual({
      status: "reset",
    });
  });
});

describe("setting a new password", () => {
  test("sets the password, signs out every session, and the code works once", async () => {
    const t = setup();
    const { email, tokens } = await registerTeam(t, "Robo Rams");
    await t.mutation(api.passwordReset.requestCode, { teamName: "Robo Rams" });
    const code = (await lastResetCode(t, email))!;

    const typed = code.toLowerCase().replace("-", " ");
    expect(await t.mutation(api.passwordReset.resetPassword, { teamName: "robo rams", code: typed, newPassword: NEW_PASSWORD })).toEqual({
      status: "reset",
    });
    expect(await signIn(t, "Robo Rams", PASSWORD)).toMatchObject({ status: "error" });
    expect(await signIn(t, "Robo Rams", NEW_PASSWORD)).toMatchObject({ status: "complete" });
    // The session from before the reset can't be refreshed
    const refreshed = await t.mutation(api.auth.refreshSession, { refreshToken: tokens.refreshToken });
    expect(JSON.stringify(refreshed)).not.toContain("accessToken");
    // Used up
    expect(await t.mutation(api.passwordReset.resetPassword, { teamName: "Robo Rams", code, newPassword: "yet another password here" })).toEqual({
      status: "error",
      userError: { error: "INVALID_CODE" },
    });
  });

  test("checks the new password like registering does, and the code still works after", async () => {
    const t = setup();
    const { email } = await registerTeam(t, "Robo Rams");
    await t.mutation(api.passwordReset.requestCode, { teamName: "Robo Rams" });
    const code = (await lastResetCode(t, email))!;
    expect(await t.mutation(api.passwordReset.resetPassword, { teamName: "Robo Rams", code, newPassword: "short" })).toMatchObject({
      status: "error",
      userError: { error: "PASSWORD_TOO_SHORT" },
    });
    expect(await t.mutation(api.passwordReset.resetPassword, { teamName: "Robo Rams", code, newPassword: NEW_PASSWORD })).toEqual({ status: "reset" });
  });

  test("a code for one team doesn't work for another", async () => {
    const t = setup();
    const robo = await registerTeam(t, "Robo Rams");
    await registerTeam(t, "Gear Heads");
    await t.mutation(api.passwordReset.requestCode, { teamName: "Robo Rams" });
    const code = (await lastResetCode(t, robo.email))!;
    expect(await t.mutation(api.passwordReset.resetPassword, { teamName: "Gear Heads", code, newPassword: NEW_PASSWORD })).toEqual({
      status: "error",
      userError: { error: "INVALID_CODE" },
    });
    expect(await signIn(t, "Gear Heads", PASSWORD)).toMatchObject({ status: "complete" });
  });

  test("a team that doesn't exist fails like a wrong code", async () => {
    const t = setup();
    expect(await t.mutation(api.passwordReset.resetPassword, { teamName: "Nobody Here", code: "ABCD-EFGH", newPassword: NEW_PASSWORD })).toEqual({
      status: "error",
      userError: { error: "INVALID_CODE" },
    });
  });

  test(`stops working after ${MAX_RESET_ATTEMPTS} wrong codes`, async () => {
    const t = setup();
    const { email } = await registerTeam(t, "Robo Rams");
    await t.mutation(api.passwordReset.requestCode, { teamName: "Robo Rams" });
    const code = (await lastResetCode(t, email))!;
    const wrong = code === "AAAA-AAAA" ? "BBBB-BBBB" : "AAAA-AAAA";
    for (let i = 0; i < MAX_RESET_ATTEMPTS; i++) {
      expect(await t.mutation(api.passwordReset.resetPassword, { teamName: "Robo Rams", code: wrong, newPassword: NEW_PASSWORD })).toMatchObject({
        userError: { error: "INVALID_CODE" },
      });
    }
    expect(await t.mutation(api.passwordReset.resetPassword, { teamName: "Robo Rams", code, newPassword: NEW_PASSWORD })).toMatchObject({
      userError: { error: "INVALID_CODE" },
    });
    expect(await signIn(t, "Robo Rams", PASSWORD)).toMatchObject({ status: "complete" });
  });

  test("expires after 30 minutes", async () => {
    vi.useFakeTimers();
    const t = setup();
    const { email } = await registerTeam(t, "Robo Rams");
    await t.mutation(api.passwordReset.requestCode, { teamName: "Robo Rams" });
    const code = (await lastResetCode(t, email))!;
    vi.advanceTimersByTime(RESET_CODE_TTL_MS + 1000);
    expect(await t.mutation(api.passwordReset.resetPassword, { teamName: "Robo Rams", code, newPassword: NEW_PASSWORD })).toMatchObject({
      userError: { error: "INVALID_CODE" },
    });
  });

  test("activates an account that wasn't activated yet: the code proves the address", async () => {
    const t = setup();
    const { email, userId } = await registerTeam(t, "Robo Rams", { activate: false });
    await t.mutation(api.passwordReset.requestCode, { teamName: "Robo Rams" });
    const code = (await lastResetCode(t, email))!;
    expect(await t.mutation(api.passwordReset.resetPassword, { teamName: "Robo Rams", code, newPassword: NEW_PASSWORD })).toEqual({ status: "reset" });
    expect(await t.run((ctx) => ctx.db.get("users", userId))).toMatchObject({ activated: true });
    expect(await t.run((ctx) => ctx.db.query("activationKeys").collect())).toHaveLength(0);
  });
});

describe("the email", () => {
  test("goes to the address with the team name and code", async () => {
    const t = setup();
    vi.stubEnv("GMAIL_ADDRESS", "coach.formwork@gmail.com");
    vi.stubEnv("GMAIL_APP_PASSWORD", "abcdefghijklmnop");
    try {
      await t.action(internal.activationEmail.sendPasswordResetCode, { to: "team@example.com", teamName: "Robo Rams", code: "K7RM-4QXP" });
    } finally {
      vi.unstubAllEnvs();
    }
    expect(mail.sendMail).toHaveBeenCalledTimes(1);
    const message = mail.sendMail.mock.calls[0][0];
    expect(message).toMatchObject({
      from: { name: "FormWork", address: "coach.formwork@gmail.com" },
      to: "team@example.com",
      subject: "Reset your FormWork password",
    });
    expect(message.text).toContain("K7RM-4QXP");
    expect(message.text).toContain("Robo Rams");
  });
});
