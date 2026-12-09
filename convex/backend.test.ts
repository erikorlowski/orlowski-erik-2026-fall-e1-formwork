import { afterEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import { setup, registerTeam, PASSWORD } from "./test.setup";
import type { FunctionArgs } from "convex/server";
import catalogJson from "../seed/catalog.json";

// JSON imports widen "v2" to string; the seed's validator checks the values when it runs
const catalogSeed = catalogJson as FunctionArgs<typeof internal.catalog.seed>;

afterEach(() => {
  vi.useRealTimers();
});

const MONTH = "2026-12";

describe("signed out", () => {
  test("queries return null and mutations refuse", async () => {
    const t = setup();
    // Something to point at, owned by a real Team
    const { as } = await registerTeam(t, "Robo Rams");
    const computerId = await as.mutation(api.computers.create, { name: "Pit Laptop", folderName: "2026-robot" });

    expect(await t.query(api.teams.current, {})).toBeNull();
    expect(await t.query(api.computers.list, {})).toBeNull();
    expect(await t.query(api.catalog.get, {})).toBeNull();
    expect(await t.query(api.aiUsage.current, { month: MONTH })).toBeNull();
    await expect(t.mutation(api.computers.create, { name: "x", folderName: "y" })).rejects.toThrow(/NOT_SIGNED_IN/);
    await expect(t.mutation(api.computers.rename, { computerId, name: "x" })).rejects.toThrow(/NOT_SIGNED_IN/);
    await expect(t.mutation(api.computers.setFolder, { computerId, folderName: "y" })).rejects.toThrow(/NOT_SIGNED_IN/);
    await expect(t.mutation(api.computers.remove, { computerId })).rejects.toThrow(/NOT_SIGNED_IN/);

    // Nothing changed
    const list = await as.query(api.computers.list, {});
    expect(list).toHaveLength(1);
    expect(list![0].name).toBe("Pit Laptop");
  });

  test("signing out ends access for that session", async () => {
    const t = setup();
    const { as, tokens } = await registerTeam(t, "Robo Rams");
    await as.mutation(api.computers.create, { name: "Pit Laptop", folderName: "2026-robot" });
    await t.mutation(api.auth.signOut, { refreshToken: tokens.refreshToken! });
    expect(await as.query(api.computers.list, {})).toBeNull();
    expect(await as.query(api.teams.current, {})).toBeNull();
    await expect(as.mutation(api.computers.create, { name: "x", folderName: "y" })).rejects.toThrow(/NOT_SIGNED_IN/);
  });
});

describe("registering a Team", () => {
  test("team names are unique regardless of case", async () => {
    const t = setup();
    await registerTeam(t, "Robo Rams");
    const again = await t.mutation(api.auth.signUpWithUsernamePassword, { username: "ROBO RAMS", password: PASSWORD });
    expect(again).toMatchObject({ status: "error", userError: { error: "USERNAME_TAKEN" } });
  });

  test("signs in with the name in any case", async () => {
    const t = setup();
    await registerTeam(t, "Robo Rams");
    const result = await t.mutation(api.auth.signInWithUsernamePassword, { username: "robo rams", password: PASSWORD });
    expect(result.status).toBe("complete");
    const wrong = await t.mutation(api.auth.signInWithUsernamePassword, { username: "Robo Rams", password: "not the password" });
    expect(wrong).toMatchObject({ status: "error", userError: { error: "INVALID_CREDENTIALS" } });
  });

  test("the Team shows its name and the default limit before and after its first write", async () => {
    const t = setup();
    const { as, userId } = await registerTeam(t, "Robo Rams");
    expect(await as.query(api.teams.current, {})).toEqual({ name: "Robo Rams", monthlyAiLimit: 200, email: "robo-rams@example.com", activated: true });
    expect(await t.run((ctx) => ctx.db.query("teams").collect())).toHaveLength(0);

    await as.mutation(api.computers.create, { name: "Pit Laptop", folderName: "2026-robot" });
    const teams = await t.run((ctx) => ctx.db.query("teams").collect());
    expect(teams).toHaveLength(1);
    expect(teams[0]).toMatchObject({ userId, name: "Robo Rams", monthlyAiLimit: 200 });
    expect(await as.query(api.teams.current, {})).toEqual({ name: "Robo Rams", monthlyAiLimit: 200, email: "robo-rams@example.com", activated: true });
  });
});

describe("computers", () => {
  test("create, list, rename, change folder and remove", async () => {
    const t = setup();
    const { as } = await registerTeam(t, "Robo Rams");
    expect(await as.query(api.computers.list, {})).toEqual([]);

    const pit = await as.mutation(api.computers.create, { name: "  Pit Laptop ", folderName: " 2026-robot " });
    await as.mutation(api.computers.create, { name: "Lab Desktop", folderName: "robot-code" });
    let list = (await as.query(api.computers.list, {}))!;
    expect(list.map((c) => c.name)).toEqual(["Pit Laptop", "Lab Desktop"]);
    expect(list[0].project).toMatchObject({ title: "2026-robot", folderName: "2026-robot" });

    await as.mutation(api.computers.rename, { computerId: pit, name: "Pit Laptop 2" });
    await as.mutation(api.computers.setFolder, { computerId: pit, folderName: "2026-robot-v2" });
    list = (await as.query(api.computers.list, {}))!;
    expect(list[0]).toMatchObject({ name: "Pit Laptop 2", project: { folderName: "2026-robot-v2", title: "2026-robot-v2" } });

    await as.mutation(api.computers.remove, { computerId: pit });
    list = (await as.query(api.computers.list, {}))!;
    expect(list.map((c) => c.name)).toEqual(["Lab Desktop"]);
    // Its Project went with it
    const projects = await t.run((ctx) => ctx.db.query("projects").collect());
    expect(projects.map((p) => p.folderName)).toEqual(["robot-code"]);
  });

  test("rejects empty and over-long names and folder names", async () => {
    const t = setup();
    const { as } = await registerTeam(t, "Robo Rams");
    await expect(as.mutation(api.computers.create, { name: "  ", folderName: "x" })).rejects.toThrow(/NAME_REQUIRED/);
    await expect(as.mutation(api.computers.create, { name: "x", folderName: " " })).rejects.toThrow(/FOLDER_REQUIRED/);
    await expect(as.mutation(api.computers.create, { name: "x".repeat(61), folderName: "y" })).rejects.toThrow(/NAME_TOO_LONG/);
    await expect(as.mutation(api.computers.create, { name: "x", folderName: "y".repeat(256) })).rejects.toThrow(/FOLDER_NAME_TOO_LONG/);
    expect(await as.query(api.computers.list, {})).toEqual([]);
  });

  test("the commands style is auto until chosen, survives a folder change, and only the owner can set it", async () => {
    const t = setup();
    const a = await registerTeam(t, "Robo Rams");
    const b = await registerTeam(t, "Gear Heads");
    const pit = await a.as.mutation(api.computers.create, { name: "Pit Laptop", folderName: "2027-robot" });
    const styleOf = async () => (await a.as.query(api.computers.list, {}))![0].project!.commandsStyle;
    expect(await styleOf()).toBe("auto");

    await a.as.mutation(api.computers.setCommandsStyle, { computerId: pit, style: "v3" });
    expect(await styleOf()).toBe("v3");
    await a.as.mutation(api.computers.setFolder, { computerId: pit, folderName: "2027-robot-v2" });
    expect(await styleOf()).toBe("v3");

    await expect(b.as.mutation(api.computers.setCommandsStyle, { computerId: pit, style: "v2" })).rejects.toThrow(/COMPUTER_NOT_FOUND/);
    await expect(t.mutation(api.computers.setCommandsStyle, { computerId: pit, style: "v2" })).rejects.toThrow(/NOT_SIGNED_IN/);
    expect(await styleOf()).toBe("v3");

    // Back to auto clears the stored choice
    await a.as.mutation(api.computers.setCommandsStyle, { computerId: pit, style: "auto" });
    expect(await styleOf()).toBe("auto");
    const projects = await t.run((ctx) => ctx.db.query("projects").collect());
    expect(projects[0].commandsStyle).toBeUndefined();
  });

  test("a Team can have at most 50 Computers", async () => {
    const t = setup();
    const { as } = await registerTeam(t, "Robo Rams");
    for (let i = 0; i < 50; i++) await as.mutation(api.computers.create, { name: `Computer ${i}`, folderName: "robot" });
    await expect(as.mutation(api.computers.create, { name: "One more", folderName: "robot" })).rejects.toThrow(/TOO_MANY_COMPUTERS/);
    expect(await as.query(api.computers.list, {})).toHaveLength(50);
  });
});

describe("Team isolation", () => {
  test("a Team can't see or change another Team's Computers", async () => {
    const t = setup();
    const a = await registerTeam(t, "Robo Rams");
    const b = await registerTeam(t, "Gear Heads");
    const aComputer = await a.as.mutation(api.computers.create, { name: "Pit Laptop", folderName: "2026-robot" });
    await b.as.mutation(api.computers.create, { name: "B Laptop", folderName: "b-robot" });

    expect((await b.as.query(api.computers.list, {}))!.map((c) => c.name)).toEqual(["B Laptop"]);
    expect((await a.as.query(api.computers.list, {}))!.map((c) => c.name)).toEqual(["Pit Laptop"]);

    await expect(b.as.mutation(api.computers.rename, { computerId: aComputer, name: "Mine now" })).rejects.toThrow(/COMPUTER_NOT_FOUND/);
    await expect(b.as.mutation(api.computers.setFolder, { computerId: aComputer, folderName: "x" })).rejects.toThrow(/COMPUTER_NOT_FOUND/);
    await expect(b.as.mutation(api.computers.remove, { computerId: aComputer })).rejects.toThrow(/COMPUTER_NOT_FOUND/);

    expect(await a.as.query(api.computers.list, {})).toEqual([
      expect.objectContaining({ name: "Pit Laptop", project: expect.objectContaining({ folderName: "2026-robot" }) }),
    ]);
  });

  test("a Team only sees its own AI usage and name", async () => {
    const t = setup();
    const a = await registerTeam(t, "Robo Rams");
    const b = await registerTeam(t, "Gear Heads");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T12:00:00Z"));
    await t.mutation(internal.aiUsage.reserve, { userId: a.userId });
    await t.mutation(internal.aiUsage.reserve, { userId: a.userId });
    expect(await a.as.query(api.aiUsage.current, { month: MONTH })).toEqual({ month: MONTH, used: 2, limit: 200 });
    expect(await b.as.query(api.aiUsage.current, { month: MONTH })).toEqual({ month: MONTH, used: 0, limit: 200 });
    expect(await b.as.query(api.teams.current, {})).toMatchObject({ name: "Gear Heads" });
  });
});

describe("AI budget", () => {
  test("counts requests and refuses at the limit without counting the refused one", async () => {
    const t = setup();
    const { as, userId } = await registerTeam(t, "Robo Rams");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T12:00:00Z"));
    await as.mutation(api.computers.create, { name: "Pit Laptop", folderName: "robot" }); // creates the team row
    await t.run(async (ctx) => {
      const team = (await ctx.db.query("teams").first())!;
      await ctx.db.patch("teams", team._id, { monthlyAiLimit: 3 }); // as if changed in the dashboard
    });

    for (const used of [1, 2, 3]) {
      expect(await t.mutation(internal.aiUsage.reserve, { userId })).toEqual({ ok: true, month: MONTH, used, limit: 3 });
    }
    expect(await t.mutation(internal.aiUsage.reserve, { userId })).toEqual({ ok: false, reason: "BUDGET_USED_UP", month: MONTH, used: 3, limit: 3 });
    expect(await as.query(api.aiUsage.current, { month: MONTH })).toEqual({ month: MONTH, used: 3, limit: 3 });
  });

  test("a failed model call gives the request back, never below zero", async () => {
    const t = setup();
    const { as, userId } = await registerTeam(t, "Robo Rams");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T12:00:00Z"));
    const reserved = await t.mutation(internal.aiUsage.reserve, { userId });
    if (!reserved.ok) throw new Error(`Not reserved: ${reserved.reason}`);
    expect(reserved.used).toBe(1);
    await t.mutation(internal.aiUsage.release, { userId, month: reserved.month });
    await t.mutation(internal.aiUsage.release, { userId, month: reserved.month });
    expect(await as.query(api.aiUsage.current, { month: MONTH })).toMatchObject({ used: 0 });
  });

  test("starts again each calendar month (UTC)", async () => {
    const t = setup();
    const { as, userId } = await registerTeam(t, "Robo Rams");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-31T23:59:00Z"));
    await t.mutation(internal.aiUsage.reserve, { userId });
    await t.mutation(internal.aiUsage.reserve, { userId });
    vi.setSystemTime(new Date("2027-01-01T00:01:00Z"));
    expect(await t.mutation(internal.aiUsage.reserve, { userId })).toMatchObject({ ok: true, month: "2027-01", used: 1 });
    expect(await as.query(api.aiUsage.current, { month: "2026-12" })).toMatchObject({ used: 2 });
    expect(await as.query(api.aiUsage.current, { month: "2027-01" })).toMatchObject({ used: 1 });
  });

  test("rejects a malformed month", async () => {
    const t = setup();
    const { as } = await registerTeam(t, "Robo Rams");
    await expect(as.query(api.aiUsage.current, { month: "2026-13" })).rejects.toThrow(/INVALID_MONTH/);
    await expect(as.query(api.aiUsage.current, { month: "December" })).rejects.toThrow(/INVALID_MONTH/);
  });
});

describe("catalog", () => {
  const small = {
    hardwareDevices: [
      { slug: "talonfx", title: "TalonFX", shortTitle: "TalonFX", tooltip: "Motor", constructorStyle: "new TalonFX(int id)" },
      { slug: "pigeon2", title: "Pigeon2", shortTitle: "Pigeon2", tooltip: "IMU", constructorStyle: "new Pigeon2(int id)" },
    ],
    deviceParameters: [
      { slug: "talonfx-id", hardwareDeviceSlug: "talonfx", title: "Device ID", configuredInInitialConstructor: true, configurationStyle: "new TalonFX(1)" },
      { slug: "pigeon2-id", hardwareDeviceSlug: "pigeon2", title: "Device ID", configuredInInitialConstructor: true, configurationStyle: "new Pigeon2(2)" },
      { slug: "talonfx-brake", hardwareDeviceSlug: "talonfx", title: "Neutral Mode", configuredInInitialConstructor: false, configurationStyle: "config.X = Brake;" },
    ],
    commonClasses: [{ slug: "rotation2d", title: "Rotation2d", tooltip: "An angle.", qualifiedName: "edu.wpi.first.math.geometry.Rotation2d" }],
  };

  test("seeds, keeps device ↔ parameter links and order, and is safe to run again", async () => {
    const t = setup();
    const { as } = await registerTeam(t, "Robo Rams");
    const first = await t.mutation(internal.catalog.seed, small);
    expect(first.hardwareDevices).toEqual({ added: 2, updated: 0, removed: 0 });
    expect(first.deviceParameters).toEqual({ added: 3, updated: 0, removed: 0 });

    const catalog = (await as.query(api.catalog.get, {}))!;
    expect(catalog.hardwareDevices.map((d) => d.slug)).toEqual(["talonfx", "pigeon2"]);
    expect(catalog.hardwareDevices[0].params.map((p) => p.slug)).toEqual(["talonfx-id", "talonfx-brake"]);
    expect(catalog.hardwareDevices[1].params.map((p) => p.slug)).toEqual(["pigeon2-id"]);
    expect(catalog.commonClasses[0].qualifiedName).toBe("edu.wpi.first.math.geometry.Rotation2d");
    expect(catalog.commonClasses[0].commandsStyle).toBe("both"); // seeded without one

    const again = await t.mutation(internal.catalog.seed, small);
    expect(again.hardwareDevices).toEqual({ added: 0, updated: 2, removed: 0 });
    expect(again.deviceParameters).toEqual({ added: 0, updated: 3, removed: 0 });
    expect(await as.query(api.catalog.get, {})).toEqual(catalog);
    expect(await t.run((ctx) => ctx.db.query("deviceParameters").collect())).toHaveLength(3);
  });

  test("items removed from the CMS are removed, and changes and new order are applied", async () => {
    const t = setup();
    const { as } = await registerTeam(t, "Robo Rams");
    await t.mutation(internal.catalog.seed, small);
    const next = {
      hardwareDevices: [{ ...small.hardwareDevices[0], tooltip: "Brushless motor" }],
      deviceParameters: [small.deviceParameters[2], small.deviceParameters[0]],
      commonClasses: [],
    };
    const result = await t.mutation(internal.catalog.seed, next);
    expect(result.hardwareDevices.removed).toBe(1);
    expect(result.deviceParameters.removed).toBe(1);
    expect(result.commonClasses.removed).toBe(1);
    const catalog = (await as.query(api.catalog.get, {}))!;
    expect(catalog.hardwareDevices).toHaveLength(1);
    expect(catalog.hardwareDevices[0].tooltip).toBe("Brushless motor");
    expect(catalog.hardwareDevices[0].params.map((p) => p.slug)).toEqual(["talonfx-brake", "talonfx-id"]);
    expect(catalog.commonClasses).toEqual([]);
  });

  test("a parameter pointing at an unknown device fails the whole seed", async () => {
    const t = setup();
    const bad = { ...small, deviceParameters: [{ ...small.deviceParameters[0], hardwareDeviceSlug: "nope" }] };
    await expect(t.mutation(internal.catalog.seed, bad)).rejects.toThrow(/unknown Hardware Device nope/);
    expect(await t.run((ctx) => ctx.db.query("hardwareDevices").collect())).toHaveLength(0);
  });

  test("the real seed file from the CMS loads", async () => {
    const t = setup();
    const { as } = await registerTeam(t, "Robo Rams");
    await t.mutation(internal.catalog.seed, catalogSeed);
    const catalog = (await as.query(api.catalog.get, {}))!;
    expect(catalog.hardwareDevices).toHaveLength(catalogSeed.hardwareDevices.length);
    expect(catalog.hardwareDevices.flatMap((d) => d.params)).toHaveLength(catalogSeed.deviceParameters.length);
    expect(catalog.commonClasses).toHaveLength(catalogSeed.commonClasses.length);
    // Commands v2 and v3 both have a Command, told apart by commandsStyle
    const commands = catalog.commonClasses.filter((c) => c.title === "Command");
    expect(commands.map((c) => [c.commandsStyle, c.qualifiedName]).sort()).toEqual([
      ["v2", "org.wpilib.command2.Command"],
      ["v3", "org.wpilib.command3.Command"],
    ]);
  });
});

describe("changing a Team's AI limit (internal)", () => {
  test("by team name, in any case; unknown names change nothing", async () => {
    const t = setup();
    const { as } = await registerTeam(t, "Robo Rams");
    expect(await t.mutation(internal.teams.setMonthlyAiLimit, { teamName: "robo rams", limit: 300 })).toEqual({ name: "Robo Rams", monthlyAiLimit: 300 });
    expect(await as.query(api.teams.current, {})).toEqual({ name: "Robo Rams", monthlyAiLimit: 300, email: "robo-rams@example.com", activated: true });
    expect(await t.mutation(internal.teams.setMonthlyAiLimit, { teamName: "Nobody", limit: 5 })).toBeNull();
    await expect(t.mutation(internal.teams.setMonthlyAiLimit, { teamName: "Robo Rams", limit: -1 })).rejects.toThrow(/INVALID_LIMIT/);
  });
});
