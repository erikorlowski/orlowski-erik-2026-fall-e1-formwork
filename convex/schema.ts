import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // One Convex Auth user per Team. The team name is the user's username in the
  // Convex Auth username component, which stores it lowercased (and NFC
  // normalized) for the case-insensitive uniqueness check.
  //
  // Every account has an email address, and can use FormWork only once it is
  // activated with the key sent to that address (see accounts.ts). The fields
  // are optional only for accounts made before emails existed: the
  // accounts:backfillExistingAccounts migration gives those the owner's email
  // address and marks them activated.
  users: defineTable({
    // The address as typed at registration (trimmed).
    email: v.optional(v.string()),
    // The same address trimmed, NFC normalized and lowercased, for the
    // duplicate check. Older accounts can share one address; new ones can't.
    normalizedEmail: v.optional(v.string()),
    activated: v.optional(v.boolean()),
  }).index("by_normalizedEmail", ["normalizedEmail"]),

  // The pending activation key of an account that isn't activated yet. One per
  // account: sending a new key replaces it. Only the key's SHA-256 is stored.
  activationKeys: defineTable({
    userId: v.id("users"),
    keyHash: v.string(),
    expiresAt: v.number(),
    // Wrong keys entered for this key. Past the limit, a new key must be sent.
    failedAttempts: v.number(),
  }).index("by_userId", ["userId"]),

  // The pending password reset code of an account (Forgot password). One per
  // account: asking again replaces it. Only the code's SHA-256 is stored.
  passwordResetCodes: defineTable({
    userId: v.id("users"),
    codeHash: v.string(),
    expiresAt: v.number(),
    // Wrong codes entered for this code. At the limit the code is deleted.
    failedAttempts: v.number(),
  }).index("by_userId", ["userId"]),

  // A Team's settings. Created on the Team's first write (see lib/team.ts),
  // because Convex Auth saves the username after its createUser callback runs.
  teams: defineTable({
    userId: v.id("users"),
    // The team name as typed at registration, for reading in the dashboard.
    name: v.string(),
    // AI requests per calendar month (UTC). Change it in the Convex dashboard.
    monthlyAiLimit: v.number(),
  }).index("by_userId", ["userId"]),

  // A Team's own Anthropic API key, used for its AI requests instead of
  // FormWork's (see teamApiKey.ts). Encrypted: never stored or returned as is.
  teamApiKeys: defineTable({
    teamId: v.id("teams"),
    ciphertext: v.string(),
    iv: v.string(),
    savedAt: v.number(),
  }).index("by_teamId", ["teamId"]),

  // `_creationTime` is the Computer's created time.
  computers: defineTable({
    teamId: v.id("teams"),
    name: v.string(),
  }).index("by_teamId", ["teamId"]),

  // One Project per Computer. Only the folder's name is stored: browsers never
  // reveal a folder's path, and the folder access itself is kept per browser in
  // IndexedDB. Folders, Files and file contents are never stored in Convex.
  projects: defineTable({
    computerId: v.id("computers"),
    title: v.string(),
    folderName: v.string(),
    // Which WPILib command library FormWork writes code for in this Project:
    // Commands v2 or v3. Missing means "auto": the browser works it out from the
    // project's imports (see commands-v3-plan.md).
    commandsStyle: v.optional(v.union(v.literal("v2"), v.literal("v3"))),
  }).index("by_computerId", ["computerId"]),

  // AI requests per Team per calendar month (UTC), e.g. month "2026-12".
  aiUsage: defineTable({
    teamId: v.id("teams"),
    month: v.string(),
    count: v.number(),
  }).index("by_teamId_and_month", ["teamId", "month"]),

  // Catalog, seeded from the Framer CMS collections of the same names.
  // `slug` is the CMS item's slug, so the seed can run again safely.
  hardwareDevices: defineTable({
    slug: v.string(),
    title: v.string(),
    // The class name alone, e.g. "DutyCycleEncoder" for
    // "DutyCycleEncoder (REV Through Bore / CTRE Mag Encoder, absolute mode)".
    shortTitle: v.string(),
    tooltip: v.string(),
    constructorStyle: v.string(),
    sortOrder: v.number(),
  })
    .index("by_slug", ["slug"])
    .index("by_sortOrder", ["sortOrder"]),

  deviceParameters: defineTable({
    slug: v.string(),
    hardwareDeviceId: v.id("hardwareDevices"),
    title: v.string(),
    configuredInInitialConstructor: v.boolean(),
    configurationStyle: v.string(),
    // Position in the Hardware Device's "Device Parameters" list.
    sortOrder: v.number(),
  })
    .index("by_slug", ["slug"])
    .index("by_hardwareDeviceId_and_sortOrder", ["hardwareDeviceId", "sortOrder"]),

  commonClasses: defineTable({
    slug: v.string(),
    title: v.string(),
    // Plain text (the CMS field is formatted text).
    tooltip: v.string(),
    // Full class name for the import line, taken from the tooltip's code,
    // e.g. "edu.wpi.first.math.geometry.Rotation2d". Empty when there is none.
    qualifiedName: v.string(),
    // Which command library the class belongs with: "v2", "v3" or "both".
    // Optional only for classes seeded before the field existed (they count as "both").
    commandsStyle: v.optional(v.union(v.literal("v2"), v.literal("v3"), v.literal("both"))),
    sortOrder: v.number(),
  })
    .index("by_slug", ["slug"])
    .index("by_sortOrder", ["sortOrder"]),
});
