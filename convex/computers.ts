// The Team's Computers, each with one Project (Workflows 3, 4, 6 and 13).
import { mutation, query, type MutationCtx } from "./_generated/server";
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { getTeamIfSignedIn, requireTeam } from "./lib/team";

export const MAX_COMPUTERS_PER_TEAM = 50;
const MAX_NAME_LENGTH = 60;
const MAX_FOLDER_NAME_LENGTH = 255;

function cleanName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) throw new ConvexError({ code: "NAME_REQUIRED" as const });
  if (trimmed.length > MAX_NAME_LENGTH) {
    throw new ConvexError({ code: "NAME_TOO_LONG" as const, maximumLength: MAX_NAME_LENGTH });
  }
  return trimmed;
}

function cleanFolderName(folderName: string): string {
  const trimmed = folderName.trim();
  if (!trimmed) throw new ConvexError({ code: "FOLDER_REQUIRED" as const });
  if (trimmed.length > MAX_FOLDER_NAME_LENGTH) {
    throw new ConvexError({ code: "FOLDER_NAME_TOO_LONG" as const, maximumLength: MAX_FOLDER_NAME_LENGTH });
  }
  return trimmed;
}

/** The Computer, if it belongs to the signed-in Team. Another Team's Computer looks the same as a missing one. */
async function ownComputer(ctx: MutationCtx, computerId: Id<"computers">): Promise<Doc<"computers">> {
  const team = await requireTeam(ctx);
  const computer = await ctx.db.get("computers", computerId);
  if (computer === null || computer.teamId !== team._id) {
    throw new ConvexError({ code: "COMPUTER_NOT_FOUND" as const });
  }
  return computer;
}

async function projectOf(ctx: MutationCtx, computerId: Id<"computers">) {
  return await ctx.db
    .query("projects")
    .withIndex("by_computerId", (q) => q.eq("computerId", computerId))
    .first();
}

/** The command library a Project's code is written for, as the team chose it. "auto" means detect it. */
export const commandsStyleChoice = v.union(v.literal("auto"), v.literal("v2"), v.literal("v3"));

const computerView = v.object({
  _id: v.id("computers"),
  name: v.string(),
  createdAt: v.number(),
  project: v.union(
    v.null(),
    v.object({ _id: v.id("projects"), title: v.string(), folderName: v.string(), commandsStyle: commandsStyleChoice }),
  ),
});

/** The Team's Computers, oldest first, each with its Project. Null when signed out. */
export const list = query({
  args: {},
  returns: v.union(v.null(), v.array(computerView)),
  handler: async (ctx) => {
    const signedIn = await getTeamIfSignedIn(ctx);
    if (signedIn === null) return null;
    const { team } = signedIn;
    if (team === null) return [];
    const computers = await ctx.db
      .query("computers")
      .withIndex("by_teamId", (q) => q.eq("teamId", team._id))
      .take(MAX_COMPUTERS_PER_TEAM);
    return await Promise.all(
      computers.map(async (computer) => {
        const project = await ctx.db
          .query("projects")
          .withIndex("by_computerId", (q) => q.eq("computerId", computer._id))
          .first();
        return {
          _id: computer._id,
          name: computer.name,
          createdAt: computer._creationTime,
          project: project && {
            _id: project._id,
            title: project.title,
            folderName: project.folderName,
            commandsStyle: project.commandsStyle ?? ("auto" as const),
          },
        };
      }),
    );
  },
});

/** Set up a new Computer and its Project (Workflow 3). */
export const create = mutation({
  args: { name: v.string(), folderName: v.string() },
  returns: v.id("computers"),
  handler: async (ctx, args) => {
    const team = await requireTeam(ctx);
    const name = cleanName(args.name);
    const folderName = cleanFolderName(args.folderName);
    const existing = await ctx.db
      .query("computers")
      .withIndex("by_teamId", (q) => q.eq("teamId", team._id))
      .take(MAX_COMPUTERS_PER_TEAM);
    if (existing.length >= MAX_COMPUTERS_PER_TEAM) {
      throw new ConvexError({ code: "TOO_MANY_COMPUTERS" as const, maximum: MAX_COMPUTERS_PER_TEAM });
    }
    const computerId = await ctx.db.insert("computers", { teamId: team._id, name });
    await ctx.db.insert("projects", { computerId, title: folderName, folderName });
    return computerId;
  },
});

export const rename = mutation({
  args: { computerId: v.id("computers"), name: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const computer = await ownComputer(ctx, args.computerId);
    await ctx.db.patch("computers", computer._id, { name: cleanName(args.name) });
    return null;
  },
});

/** Choose a different project folder for a Computer (Workflow 6). */
export const setFolder = mutation({
  args: { computerId: v.id("computers"), folderName: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const computer = await ownComputer(ctx, args.computerId);
    const folderName = cleanFolderName(args.folderName);
    const project = await projectOf(ctx, computer._id);
    if (project === null) {
      await ctx.db.insert("projects", { computerId: computer._id, title: folderName, folderName });
    } else {
      await ctx.db.patch("projects", project._id, { title: folderName, folderName });
    }
    return null;
  },
});

/**
 * Choose which command library FormWork writes code for on this Computer's Project:
 * "v2", "v3", or "auto" to detect it from the project's imports.
 */
export const setCommandsStyle = mutation({
  args: { computerId: v.id("computers"), style: commandsStyleChoice },
  returns: v.null(),
  handler: async (ctx, args) => {
    const computer = await ownComputer(ctx, args.computerId);
    const project = await projectOf(ctx, computer._id);
    if (project === null) throw new ConvexError({ code: "PROJECT_NOT_FOUND" as const });
    await ctx.db.patch("projects", project._id, { commandsStyle: args.style === "auto" ? undefined : args.style });
    return null;
  },
});

/** Remove a Computer and its Project (Workflow 13). Nothing on disk is touched. */
export const remove = mutation({
  args: { computerId: v.id("computers") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const computer = await ownComputer(ctx, args.computerId);
    for await (const project of ctx.db
      .query("projects")
      .withIndex("by_computerId", (q) => q.eq("computerId", computer._id))) {
      await ctx.db.delete("projects", project._id);
    }
    await ctx.db.delete("computers", computer._id);
    return null;
  },
});
