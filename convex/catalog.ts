// Hardware Devices, Device Parameters and Common Classes for the Create pages.
// Seeded from the Framer CMS with `seed` (see scripts/build-catalog-seed.mjs).
import { internalMutation, query } from "./_generated/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { getActivatedUserId } from "./lib/team";

const MAX_ITEMS = 500;

/** Which command library a Common Class belongs with. */
const commandsStyle = v.union(v.literal("v2"), v.literal("v3"), v.literal("both"));

/** The whole catalog, in CMS order, with each device's parameters nested. Null when signed out. */
export const get = query({
  args: {},
  returns: v.union(v.null(), v.object({
    hardwareDevices: v.array(
      v.object({
        slug: v.string(),
        title: v.string(),
        shortTitle: v.string(),
        tooltip: v.string(),
        constructorStyle: v.string(),
        params: v.array(
          v.object({
            slug: v.string(),
            title: v.string(),
            configuredInInitialConstructor: v.boolean(),
            configurationStyle: v.string(),
          }),
        ),
      }),
    ),
    commonClasses: v.array(
      v.object({ slug: v.string(), title: v.string(), tooltip: v.string(), qualifiedName: v.string(), commandsStyle }),
    ),
  })),
  handler: async (ctx) => {
    if ((await getActivatedUserId(ctx)) === null) return null;
    const devices = await ctx.db.query("hardwareDevices").withIndex("by_sortOrder").take(MAX_ITEMS);
    const hardwareDevices = await Promise.all(
      devices.map(async (device) => {
        const params = await ctx.db
          .query("deviceParameters")
          .withIndex("by_hardwareDeviceId_and_sortOrder", (q) => q.eq("hardwareDeviceId", device._id))
          .take(MAX_ITEMS);
        return {
          slug: device.slug,
          title: device.title,
          shortTitle: device.shortTitle,
          tooltip: device.tooltip,
          constructorStyle: device.constructorStyle,
          params: params.map((p) => ({
            slug: p.slug,
            title: p.title,
            configuredInInitialConstructor: p.configuredInInitialConstructor,
            configurationStyle: p.configurationStyle,
          })),
        };
      }),
    );
    const classes = await ctx.db.query("commonClasses").withIndex("by_sortOrder").take(MAX_ITEMS);
    return {
      hardwareDevices,
      commonClasses: classes.map((c) => ({
        slug: c.slug,
        title: c.title,
        tooltip: c.tooltip,
        qualifiedName: c.qualifiedName,
        commandsStyle: c.commandsStyle ?? ("both" as const),
      })),
    };
  },
});

const seedDevice = v.object({
  slug: v.string(),
  title: v.string(),
  shortTitle: v.string(),
  tooltip: v.string(),
  constructorStyle: v.string(),
});
const seedParameter = v.object({
  slug: v.string(),
  hardwareDeviceSlug: v.string(),
  title: v.string(),
  configuredInInitialConstructor: v.boolean(),
  configurationStyle: v.string(),
});
const seedClass = v.object({
  slug: v.string(),
  title: v.string(),
  tooltip: v.string(),
  qualifiedName: v.string(),
  commandsStyle: v.optional(commandsStyle),
});

/**
 * Load the catalog. Safe to run again: items are matched by slug and updated,
 * new ones are added, and items no longer in the input are removed. Array order
 * is the display order; each device's parameters keep their order in the input.
 *
 *   npx convex run catalog:seed "$(cat seed/catalog.json)"
 */
export const seed = internalMutation({
  args: {
    hardwareDevices: v.array(seedDevice),
    deviceParameters: v.array(seedParameter),
    commonClasses: v.array(seedClass),
  },
  returns: v.object({
    hardwareDevices: v.object({ added: v.number(), updated: v.number(), removed: v.number() }),
    deviceParameters: v.object({ added: v.number(), updated: v.number(), removed: v.number() }),
    commonClasses: v.object({ added: v.number(), updated: v.number(), removed: v.number() }),
  }),
  handler: async (ctx, args) => {
    const counts = () => ({ added: 0, updated: 0, removed: 0 });
    const result = { hardwareDevices: counts(), deviceParameters: counts(), commonClasses: counts() };

    // Hardware Devices
    const deviceIds = new Map<string, Id<"hardwareDevices">>();
    for (const [sortOrder, device] of args.hardwareDevices.entries()) {
      const existing = await ctx.db
        .query("hardwareDevices")
        .withIndex("by_slug", (q) => q.eq("slug", device.slug))
        .unique();
      if (existing) {
        await ctx.db.patch("hardwareDevices", existing._id, { ...device, sortOrder });
        deviceIds.set(device.slug, existing._id);
        result.hardwareDevices.updated++;
      } else {
        deviceIds.set(device.slug, await ctx.db.insert("hardwareDevices", { ...device, sortOrder }));
        result.hardwareDevices.added++;
      }
    }

    // Device Parameters, numbered within each device
    const keptParams = new Set<string>();
    const nextOrder = new Map<string, number>();
    for (const param of args.deviceParameters) {
      const hardwareDeviceId = deviceIds.get(param.hardwareDeviceSlug);
      if (!hardwareDeviceId) {
        throw new Error(`Device Parameter ${param.slug} refers to unknown Hardware Device ${param.hardwareDeviceSlug}`);
      }
      const sortOrder = nextOrder.get(param.hardwareDeviceSlug) ?? 0;
      nextOrder.set(param.hardwareDeviceSlug, sortOrder + 1);
      const { hardwareDeviceSlug: _, ...fields } = param;
      const doc = { ...fields, hardwareDeviceId, sortOrder };
      const existing = await ctx.db
        .query("deviceParameters")
        .withIndex("by_slug", (q) => q.eq("slug", param.slug))
        .unique();
      if (existing) {
        await ctx.db.patch("deviceParameters", existing._id, doc);
        result.deviceParameters.updated++;
      } else {
        await ctx.db.insert("deviceParameters", doc);
        result.deviceParameters.added++;
      }
      keptParams.add(param.slug);
    }

    // Common Classes
    const keptClasses = new Set<string>();
    for (const [sortOrder, item] of args.commonClasses.entries()) {
      const existing = await ctx.db
        .query("commonClasses")
        .withIndex("by_slug", (q) => q.eq("slug", item.slug))
        .unique();
      if (existing) {
        await ctx.db.patch("commonClasses", existing._id, { ...item, commandsStyle: item.commandsStyle ?? "both", sortOrder });
        result.commonClasses.updated++;
      } else {
        await ctx.db.insert("commonClasses", { ...item, commandsStyle: item.commandsStyle ?? "both", sortOrder });
        result.commonClasses.added++;
      }
      keptClasses.add(item.slug);
    }

    // Remove what's no longer in the CMS
    for await (const param of ctx.db.query("deviceParameters")) {
      if (!keptParams.has(param.slug)) {
        await ctx.db.delete("deviceParameters", param._id);
        result.deviceParameters.removed++;
      }
    }
    for await (const device of ctx.db.query("hardwareDevices")) {
      if (!deviceIds.has(device.slug)) {
        await ctx.db.delete("hardwareDevices", device._id);
        result.hardwareDevices.removed++;
      }
    }
    for await (const item of ctx.db.query("commonClasses")) {
      if (!keptClasses.has(item.slug)) {
        await ctx.db.delete("commonClasses", item._id);
        result.commonClasses.removed++;
      }
    }
    return result;
  },
});
