// Tests for Ask AI and the AI Line assistant. The model call is mocked: these check
// the budget, the rate limit, the input limits, the answer checks and the logs.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import { setup, registerTeamWithApiKey } from "./test.setup";
import { AI_TIMEOUT_MS } from "./lib/aiModel";

const create = vi.fn();
/** The timeout each Anthropic client was made with. */
const clientTimeouts: unknown[] = [];

vi.mock("@anthropic-ai/sdk", async (importOriginal) => {
  const actual: any = await importOriginal();
  // Same class (so the typed error classes stay), with the API call replaced
  class FakeAnthropic extends actual.default {
    constructor(options: { timeout?: number }) {
      super(options);
      clientTimeouts.push(options.timeout);
      (this as any).beta = { messages: { create } };
    }
  }
  return { ...actual, default: FakeAnthropic };
});

const SECRET = "SECRET_ROBOT_CODE_7731";
const intake = {
  path: "src/main/java/frc/robot/subsystems/Intake.java",
  text: `package frc.robot.subsystems;\n\npublic class Intake {\n    private final int id = 12 // ${SECRET}\n}\n`,
};
const constants = { path: "src/main/java/frc/robot/Constants.java", text: "package frc.robot;\n\npublic final class Constants {}\n" };

function modelReturns(json: unknown, stop_reason = "end_turn") {
  create.mockResolvedValueOnce({ stop_reason, content: [{ type: "text", text: JSON.stringify(json) }] });
}
const goodSuggestion = {
  code: "```java\n    private final int id = 12;\n```",
  explanation: "Adds the missing semicolon.",
  replacesLine: true,
  alsoLookedAt: ["Constants.java", "Invented.java"],
  missingContext: null,
};

async function used(as: any) {
  return (await as.query(api.aiUsage.current, { month: new Date().toISOString().slice(0, 7) }))!.used;
}

beforeEach(() => {
  create.mockReset();
  clientTimeouts.length = 0;
});
afterEach(() => vi.restoreAllMocks());

describe("AI Line assistant", () => {
  test("returns a checked suggestion and counts one request", async () => {
    const t = setup();
    const { as } = await registerTeamWithApiKey(t, "Robo Rams");
    modelReturns(goodSuggestion);
    const r = await as.action(api.ai.lineAssist, { openFile: intake, line: 4, instruction: "", otherFiles: [constants] });
    expect(r.status).toBe("ok");
    if (r.status !== "ok") return;
    expect(r.suggestion.code).toBe("    private final int id = 12;"); // fence removed
    expect(r.suggestion.replacesLine).toBe(true);
    expect(r.suggestion.alsoLookedAt).toEqual(["Constants.java"]); // files that weren't sent are dropped
    expect(r.budget).toEqual({ used: 1, limit: 200 });
    expect(await used(as)).toBe(1);

    // The request uses the model in one place, JSON output and refusal fallbacks
    const request = create.mock.calls[0][0];
    expect(request.model).toBe("claude-opus-5-5");
    expect(request.output_config.format.type).toBe("json_schema");
    expect(request.fallbacks).toBe("default");
  });

  test("the project's command style reaches the prompt", async () => {
    const t = setup();
    const { as } = await registerTeamWithApiKey(t, "Robo Rams");
    modelReturns(goodSuggestion);
    await as.action(api.ai.lineAssist, {
      openFile: intake, line: 4, instruction: "", otherFiles: [], style: { commands: "v3", wpilibYear: 2027 },
    });
    const v3 = create.mock.calls[0][0].system as string;
    expect(v3).toMatch(/Commands v3/);
    expect(v3).toMatch(/coroutine\.yield\(\)/);
    expect(v3).toMatch(/org\.wpilib packages/);

    modelReturns(goodSuggestion);
    await as.action(api.ai.lineAssist, { openFile: intake, line: 4, instruction: "", otherFiles: [], style: { commands: "v2" } });
    const v2 = create.mock.calls[1][0].system as string;
    expect(v2).toMatch(/Commands v2/);
    expect(v2).not.toMatch(/Commands v3/);

    // Without a style (an older page), the prompt names neither
    modelReturns(goodSuggestion);
    const r = await as.action(api.ai.lineAssist, { openFile: intake, line: 4, instruction: "", otherFiles: [] });
    expect(r.status).toBe("ok");
    expect(create.mock.calls[2][0].system).not.toMatch(/Commands v[23]/);
  });

  test("in a v3 project, a loop without a yield gets a warning", async () => {
    const t = setup();
    const { as } = await registerTeamWithApiKey(t, "Robo Rams");
    const loop = { ...goodSuggestion, code: "while (!atTop()) {\n    motor.setVoltage(6);\n}", replacesLine: false };
    modelReturns(loop);
    let r = await as.action(api.ai.lineAssist, { openFile: intake, line: 4, instruction: "", otherFiles: [], style: { commands: "v3" } });
    expect(r.status === "ok" && r.suggestion.missingContext).toMatch(/no coroutine\.yield\(\)/);

    // The same code in a v2 project, or a v3 loop that yields, gets none
    modelReturns(loop);
    r = await as.action(api.ai.lineAssist, { openFile: intake, line: 4, instruction: "", otherFiles: [], style: { commands: "v2" } });
    expect(r.status === "ok" && r.suggestion.missingContext).toBeNull();
    modelReturns({ ...loop, code: "while (!atTop()) {\n    motor.setVoltage(6);\n    coroutine.yield();\n}" });
    r = await as.action(api.ai.lineAssist, { openFile: intake, line: 4, instruction: "", otherFiles: [], style: { commands: "v3" } });
    expect(r.status === "ok" && r.suggestion.missingContext).toBeNull();

    // Ask AI puts the warning in the note
    modelReturns({ answer: "Loop until the top.", code: "while (!atTop()) { motor.setVoltage(6); }", locations: [], lookedAt: [], missingContext: null, note: null });
    const other = await registerTeamWithApiKey(t, "Gear Heads"); // a fresh rate limit
    const a = await other.as.action(api.ai.askAI, { question: "How?", openFile: intake, otherFiles: [], style: { commands: "v3" } });
    expect(a.status).toBe("ok");
    expect(a.status === "ok" && a.answer.note).toMatch(/no coroutine\.yield\(\)/);
  });

  test("a line outside the file is refused without counting", async () => {
    const t = setup();
    const { as } = await registerTeamWithApiKey(t, "Robo Rams");
    const r = await as.action(api.ai.lineAssist, { openFile: intake, line: 99, instruction: "", otherFiles: [] });
    expect(r.status).toBe("error");
    expect(create).not.toHaveBeenCalled();
    expect(await used(as)).toBe(0);
  });
});

describe("Ask AI", () => {
  test("keeps only locations in files that were sent, and fixes line numbers", async () => {
    const t = setup();
    const { as } = await registerTeamWithApiKey(t, "Robo Rams");
    modelReturns({
      answer: "Add a semicolon.",
      code: null,
      locations: [
        { filePath: "Intake.java", line: 4, label: "Intake.java · line 4", code: "", instruction: "Add the ;" },
        { filePath: intake.path, line: 500, label: "", code: "", instruction: "" },
        { filePath: "src/Nowhere.java", line: 1, label: "x", code: "", instruction: "" },
      ],
      lookedAt: ["Intake.java"],
      missingContext: "RobotContainer.java",
      note: null,
    });
    const r = await as.action(api.ai.askAI, { question: "Why won't it build?", openFile: intake, otherFiles: [] });
    expect(r.status).toBe("ok");
    if (r.status !== "ok") return;
    expect(r.answer.locations.map((l) => [l.filePath, l.line])).toEqual([
      [intake.path, 4], // bare file name mapped to its path
      [intake.path, 6], // line clamped to the file's length
    ]);
    expect(r.answer.missingContext).toBe("RobotContainer.java");
  });

  test("an empty question is refused without counting", async () => {
    const t = setup();
    const { as } = await registerTeamWithApiKey(t, "Robo Rams");
    const r = await as.action(api.ai.askAI, { question: "   ", openFile: null, otherFiles: [] });
    expect(r.status).toBe("error");
    expect(create).not.toHaveBeenCalled();
  });

  test("too much context is refused without counting", async () => {
    const t = setup();
    const { as } = await registerTeamWithApiKey(t, "Robo Rams");
    const big = Array.from({ length: 9 }, (_, i) => ({ path: `F${i}.java`, text: "x" }));
    const r = await as.action(api.ai.askAI, { question: "Hi", openFile: intake, otherFiles: big });
    expect(r.status).toBe("tooLarge");
    expect(create).not.toHaveBeenCalled();
    expect(await used(as)).toBe(0);
  });
});

describe("budget, failures and limits", () => {
  test("a failed model call gives the request back", async () => {
    const t = setup();
    const { as } = await registerTeamWithApiKey(t, "Robo Rams");
    const { APIError } = (await vi.importActual<any>("@anthropic-ai/sdk")).default;
    create.mockRejectedValueOnce(new APIError(500, { type: "error" }, "server error", new Headers()));
    const r = await as.action(api.ai.askAI, { question: "Hi", openFile: intake, otherFiles: [] });
    expect(r).toMatchObject({ status: "error", budget: { used: 0 } });
    expect(await used(as)).toBe(0);
  });

  test("a connection failure or a timeout says so and gives the request back", async () => {
    const t = setup();
    const { as } = await registerTeamWithApiKey(t, "Robo Rams");
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    const { APIConnectionError, APIConnectionTimeoutError } = (await vi.importActual<any>("@anthropic-ai/sdk")).default;

    create.mockRejectedValueOnce(new APIConnectionError({ cause: new TypeError("fetch failed") }));
    const offline = await as.action(api.ai.askAI, { question: "Hi", openFile: intake, otherFiles: [] });
    expect(offline).toMatchObject({ status: "error", message: expect.stringContaining("couldn’t reach the AI service"), budget: { used: 0 } });
    expect(errorLog).toHaveBeenLastCalledWith("AI request failed to connect");

    create.mockRejectedValueOnce(new APIConnectionTimeoutError());
    const slow = await as.action(api.ai.lineAssist, { openFile: intake, line: 4, instruction: "", otherFiles: [] });
    expect(slow).toMatchObject({ status: "error", message: expect.stringContaining("took too long"), budget: { used: 0 } });
    expect(errorLog).toHaveBeenLastCalledWith("AI request timed out");

    expect(await used(as)).toBe(0);
  });

  test("both tools set a timeout instead of the SDK's 10 minutes", async () => {
    const t = setup();
    const { as } = await registerTeamWithApiKey(t, "Robo Rams");
    modelReturns(goodSuggestion);
    await as.action(api.ai.lineAssist, { openFile: intake, line: 4, instruction: "", otherFiles: [] });
    modelReturns({ answer: "Yes.", code: null, locations: [], lookedAt: [], missingContext: null, note: null });
    await as.action(api.ai.askAI, { question: "Hi", openFile: intake, otherFiles: [] });
    expect(clientTimeouts).toEqual([AI_TIMEOUT_MS, AI_TIMEOUT_MS]);
  });

  test("a refusal, an unreadable answer or a cut-off answer give the request back", async () => {
    const t = setup();
    const { as } = await registerTeamWithApiKey(t, "Robo Rams");
    modelReturns(goodSuggestion, "refusal");
    create.mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: "not json" }] });
    modelReturns(goodSuggestion, "max_tokens");
    for (let i = 0; i < 3; i++) {
      const r = await as.action(api.ai.lineAssist, { openFile: intake, line: 4, instruction: "", otherFiles: [] });
      expect(r.status).toBe("error");
    }
    expect(await used(as)).toBe(0);
  });

  test("an answer that fails the checks gives the request back", async () => {
    const t = setup();
    const { as } = await registerTeamWithApiKey(t, "Robo Rams");
    modelReturns({ ...goodSuggestion, code: "   " });
    const r = await as.action(api.ai.lineAssist, { openFile: intake, line: 4, instruction: "", otherFiles: [] });
    expect(r.status).toBe("error");
    expect(await used(as)).toBe(0);
  });

  test("failed requests still count toward the rate limit, so a failing loop is stopped too", async () => {
    const t = setup();
    const { as } = await registerTeamWithApiKey(t, "Robo Rams");
    for (let i = 0; i < 3; i++) create.mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: "not json" }] });
    const statuses = []
    for (let i = 0; i < 4; i++) statuses.push((await as.action(api.ai.askAI, { question: "Hi", openFile: intake, otherFiles: [] })).status);
    expect(statuses).toEqual(["error", "error", "error", "rateLimited"]);
    expect(await used(as)).toBe(0);
  });

  test("at the Team's limit the request is refused on the server and the model isn't called", async () => {
    const t = setup();
    const { as } = await registerTeamWithApiKey(t, "Robo Rams");
    await as.mutation(api.computers.create, { name: "Pit Laptop", folderName: "robot" }); // creates the team row
    await t.run(async (ctx) => {
      const team = (await ctx.db.query("teams").first())!;
      await ctx.db.patch("teams", team._id, { monthlyAiLimit: 1 });
    });
    modelReturns(goodSuggestion);
    expect((await as.action(api.ai.lineAssist, { openFile: intake, line: 4, instruction: "", otherFiles: [] })).status).toBe("ok");
    const r = await as.action(api.ai.askAI, { question: "Hi", openFile: intake, otherFiles: [] });
    expect(r).toEqual({ status: "budgetUsedUp", budget: { used: 1, limit: 1 } });
    expect(create).toHaveBeenCalledTimes(1);
  });

  test("a Team can't send requests in a loop", async () => {
    const t = setup();
    const { as } = await registerTeamWithApiKey(t, "Robo Rams");
    for (let i = 0; i < 4; i++) modelReturns(goodSuggestion);
    const results = [];
    for (let i = 0; i < 4; i++) {
      results.push(await as.action(api.ai.lineAssist, { openFile: intake, line: 4, instruction: "", otherFiles: [] }));
    }
    expect(results.map((r) => r.status)).toEqual(["ok", "ok", "ok", "rateLimited"]);
    expect(await used(as)).toBe(3);
  });

  test("signed out: refused, nothing counted, model not called", async () => {
    const t = setup();
    const r = await t.action(api.ai.askAI, { question: "Hi", openFile: intake, otherFiles: [] });
    expect(r.status).toBe("error");
    expect(create).not.toHaveBeenCalled();
  });

  test("file contents and answers never reach the logs", async () => {
    const t = setup();
    const { as } = await registerTeamWithApiKey(t, "Robo Rams");
    const logged: string[] = [];
    for (const level of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => void logged.push(args.map(String).join(" ")));
    }
    const { APIError } = (await vi.importActual<any>("@anthropic-ai/sdk")).default;
    create.mockRejectedValueOnce(new APIError(500, { type: "error", message: SECRET }, SECRET, new Headers()));
    await as.action(api.ai.askAI, { question: `about ${SECRET}`, openFile: intake, otherFiles: [] });
    modelReturns({ ...goodSuggestion, explanation: SECRET });
    await as.action(api.ai.lineAssist, { openFile: intake, line: 4, instruction: SECRET, otherFiles: [] });
    expect(logged.join("\n")).not.toContain(SECRET);
  });
});
