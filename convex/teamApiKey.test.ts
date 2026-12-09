// Tests for a Team's own Anthropic API key (teamApiKey.ts and its use in ai.ts).
// Anthropic is never called: the key check is a stubbed fetch and the model a mock.
// A Team without a saved key has no AI (there is no shared FormWork key).
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import { setup, registerTeam } from "./test.setup";

const create = vi.fn();
/** The API key each Anthropic client was made with. */
const clientKeys: string[] = [];

vi.mock("@anthropic-ai/sdk", async (importOriginal) => {
  const actual: any = await importOriginal();
  class FakeAnthropic extends actual.default {
    constructor(options: { apiKey: string }) {
      super(options);
      clientKeys.push(options.apiKey);
      (this as any).beta = { messages: { create } };
    }
  }
  return { ...actual, default: FakeAnthropic };
});

const TEAM_KEY = "sk-ant-api03-TEAMKEY_abcdefghijklmnopqrstuvwxyz0123456789";
const OTHER_KEY = "sk-ant-api03-OTHERKEY_zyxwvutsrqponmlkjihgfedcba9876543210";
const SECRET = "test secret for team api keys";

/** Anthropic's answer to the key check: a status code, or a network failure. */
function anthropicCheckReturns(status: number | "offline") {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => {
    if (status === "offline") throw new TypeError("fetch failed");
    return new Response("{}", { status });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function modelAnswers() {
  create.mockResolvedValue({
    stop_reason: "end_turn",
    content: [{ type: "text", text: JSON.stringify({ answer: "Use a PID controller.", code: null, locations: [], lookedAt: [], missingContext: null, note: null }) }],
  });
}

const ask = (as: any) => as.action(api.ai.askAI, { question: "How do I hold my arm still?", openFile: null, otherFiles: [] });

/** Every console message so far, to check the key never appears in logs. */
let logs: string[];

beforeEach(() => {
  create.mockReset();
  clientKeys.length = 0;
  vi.stubEnv("TEAM_API_KEY_SECRET", SECRET);
  logs = [];
  for (const method of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      logs.push(args.map(String).join(" "));
    });
  }
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("saving a key", () => {
  test("checks it with Anthropic, stores it encrypted, and only says that it's set", async () => {
    const t = setup();
    const { as } = await registerTeam(t, "Robo Rams");
    expect(await as.query(api.teamApiKey.status, {})).toEqual({ hasKey: false, savedAt: null });

    const fetchMock = anthropicCheckReturns(200);
    expect(await as.action(api.teamApiKey.save, { apiKey: `  ${TEAM_KEY} ` })).toEqual({ status: "saved" });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.anthropic.com/v1/models?limit=1");
    expect((init!.headers as Record<string, string>)["x-api-key"]).toBe(TEAM_KEY);

    const status = await as.query(api.teamApiKey.status, {});
    expect(status).toEqual({ hasKey: true, savedAt: expect.any(Number) });
    expect(JSON.stringify(status)).not.toContain("sk-ant");
    expect(JSON.stringify(await as.query(api.teams.current, {}))).not.toContain("sk-ant");

    // Encrypted at rest: no part of the key in the database
    const rows = await t.run((ctx) => ctx.db.query("teamApiKeys").collect());
    expect(rows).toHaveLength(1);
    const stored = JSON.stringify(rows);
    expect(stored).not.toContain("sk-ant");
    expect(stored).not.toContain("TEAMKEY");
    expect(logs.join("\n")).not.toContain("TEAMKEY");
  });

  test("refuses something that isn't an Anthropic key, without calling Anthropic", async () => {
    const t = setup();
    const { as } = await registerTeam(t, "Robo Rams");
    const fetchMock = anthropicCheckReturns(200);
    for (const apiKey of ["", "hello", "sk-ant-short", "sk-proj-abcdefghijklmnopqrstuvwxyz", `${TEAM_KEY} extra`]) {
      expect(await as.action(api.teamApiKey.save, { apiKey })).toEqual({
        status: "error",
        userError: { error: "INVALID_FORMAT" },
      });
    }
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await as.query(api.teamApiKey.status, {})).toMatchObject({ hasKey: false });
  });

  test("doesn't save a key Anthropic rejects, or one it couldn't check", async () => {
    const t = setup();
    const { as } = await registerTeam(t, "Robo Rams");
    anthropicCheckReturns(401);
    expect(await as.action(api.teamApiKey.save, { apiKey: TEAM_KEY })).toEqual({ status: "error", userError: { error: "KEY_REJECTED" } });
    anthropicCheckReturns(500);
    expect(await as.action(api.teamApiKey.save, { apiKey: TEAM_KEY })).toEqual({ status: "error", userError: { error: "CHECK_FAILED" } });
    anthropicCheckReturns("offline");
    expect(await as.action(api.teamApiKey.save, { apiKey: TEAM_KEY })).toEqual({ status: "error", userError: { error: "CHECK_FAILED" } });
    expect(await as.query(api.teamApiKey.status, {})).toMatchObject({ hasKey: false });
    expect(logs.join("\n")).not.toContain("TEAMKEY");
  });

  test("a new key replaces the old one", async () => {
    const t = setup();
    const { as } = await registerTeam(t, "Robo Rams");
    anthropicCheckReturns(200);
    await as.action(api.teamApiKey.save, { apiKey: OTHER_KEY });
    await as.action(api.teamApiKey.save, { apiKey: TEAM_KEY });
    expect(await t.run((ctx) => ctx.db.query("teamApiKeys").collect())).toHaveLength(1);
    modelAnswers();
    await ask(as);
    expect(clientKeys).toEqual([TEAM_KEY]);
  });

  test("is rate limited per Team", async () => {
    const t = setup();
    const { as } = await registerTeam(t, "Robo Rams");
    const fetchMock = anthropicCheckReturns(401);
    for (let i = 0; i < 5; i++) await as.action(api.teamApiKey.save, { apiKey: TEAM_KEY });
    expect(await as.action(api.teamApiKey.save, { apiKey: TEAM_KEY })).toMatchObject({
      status: "error",
      userError: { error: "RATE_LIMITED" },
    });
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  test("needs TEAM_API_KEY_SECRET on the deployment", async () => {
    const t = setup();
    const { as } = await registerTeam(t, "Robo Rams");
    vi.stubEnv("TEAM_API_KEY_SECRET", "");
    const fetchMock = anthropicCheckReturns(200);
    expect(await as.action(api.teamApiKey.save, { apiKey: TEAM_KEY })).toEqual({ status: "error", userError: { error: "NOT_SET_UP" } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("signed out or not activated, it refuses", async () => {
    const t = setup();
    anthropicCheckReturns(200);
    await expect(t.action(api.teamApiKey.save, { apiKey: TEAM_KEY })).rejects.toThrow(/NOT_SIGNED_IN/);
    await expect(t.mutation(api.teamApiKey.remove, {})).rejects.toThrow(/NOT_SIGNED_IN/);
    expect(await t.query(api.teamApiKey.status, {})).toBeNull();

    const { as } = await registerTeam(t, "Robo Rams", { activate: false });
    await expect(as.action(api.teamApiKey.save, { apiKey: TEAM_KEY })).rejects.toThrow(/NOT_ACTIVATED/);
    await expect(as.mutation(api.teamApiKey.remove, {})).rejects.toThrow(/NOT_ACTIVATED/);
    expect(await as.query(api.teamApiKey.status, {})).toBeNull();
  });
});

describe("AI requests", () => {
  test("use the Team's key; without one, AI is off and nothing is counted", async () => {
    const t = setup();
    const { as } = await registerTeam(t, "Robo Rams");
    const off = { status: "error", message: "AI is off for your team. Add your team’s Anthropic API key on Home to use it.", budget: null };
    expect(await ask(as)).toEqual(off);
    expect(await as.action(api.ai.lineAssist, { openFile: { path: "Robot.java", text: "class Robot {}" }, line: 1, instruction: "", otherFiles: [] })).toEqual(off);
    expect(create).not.toHaveBeenCalled();

    anthropicCheckReturns(200);
    await as.action(api.teamApiKey.save, { apiKey: TEAM_KEY });
    modelAnswers();
    const answer = await ask(as);
    expect(answer.status).toBe("ok");
    expect(clientKeys).toEqual([TEAM_KEY]);
    // The answer never carries the key
    expect(JSON.stringify(answer)).not.toContain("sk-ant");

    await as.mutation(api.teamApiKey.remove, {});
    expect(await as.query(api.teamApiKey.status, {})).toEqual({ hasKey: false, savedAt: null });
    expect(await ask(as)).toEqual(off);
    expect(clientKeys).toEqual([TEAM_KEY]);
    // Only the one request that ran was counted
    expect(await as.query(api.aiUsage.current, { month: new Date().toISOString().slice(0, 7) })).toMatchObject({ used: 1 });
    expect(logs.join(" | ")).not.toContain("TEAMKEY");
  });

  test("one Team's key is never used for another Team", async () => {
    const t = setup();
    const robo = await registerTeam(t, "Robo Rams");
    const gear = await registerTeam(t, "Gear Heads");
    anthropicCheckReturns(200);
    await robo.as.action(api.teamApiKey.save, { apiKey: TEAM_KEY });
    expect(await gear.as.query(api.teamApiKey.status, {})).toMatchObject({ hasKey: false });
    modelAnswers();
    expect(await ask(gear.as)).toMatchObject({ status: "error", message: expect.stringContaining("AI is off") });
    expect(clientKeys).toEqual([]);
  });

  test("a Team key Anthropic stops accepting gives a message about the Team's key, and the request back", async () => {
    const t = setup();
    const { as } = await registerTeam(t, "Robo Rams");
    anthropicCheckReturns(200);
    await as.action(api.teamApiKey.save, { apiKey: TEAM_KEY });
    const Anthropic: any = (await import("@anthropic-ai/sdk")).default;
    create.mockRejectedValueOnce(new Anthropic.AuthenticationError(401, { type: "error" }, "invalid x-api-key", new Headers()));
    const r = await ask(as);
    expect(r).toMatchObject({ status: "error", message: expect.stringContaining("rejected your team’s API key") });
    expect(r.budget).toMatchObject({ used: 0 });
    expect(logs.join("\n")).not.toContain("TEAMKEY");
  });

  test("a key that can't be decrypted (the secret changed) asks the Team to enter it again", async () => {
    const t = setup();
    const { as } = await registerTeam(t, "Robo Rams");
    anthropicCheckReturns(200);
    await as.action(api.teamApiKey.save, { apiKey: TEAM_KEY });
    vi.stubEnv("TEAM_API_KEY_SECRET", "a different secret");
    expect(await ask(as)).toMatchObject({ status: "error", message: "Your team’s API key can’t be used. Enter it again on Home." });
    expect(create).not.toHaveBeenCalled();
  });

  test("a sealed key copied onto another Team doesn't open", async () => {
    const t = setup();
    const robo = await registerTeam(t, "Robo Rams");
    const gear = await registerTeam(t, "Gear Heads");
    anthropicCheckReturns(200);
    await robo.as.action(api.teamApiKey.save, { apiKey: TEAM_KEY });
    await gear.as.action(api.teamApiKey.save, { apiKey: OTHER_KEY });
    await t.run(async (ctx) => {
      const rows = await ctx.db.query("teamApiKeys").collect();
      const [robos, gears] = rows;
      await ctx.db.patch("teamApiKeys", gears._id, { ciphertext: robos.ciphertext, iv: robos.iv });
    });
    expect(await ask(gear.as)).toMatchObject({ status: "error", message: expect.stringContaining("Enter it again") });
    expect(create).not.toHaveBeenCalled();
  });
});
