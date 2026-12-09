import { internalMutation } from "./_generated/server";
import { v } from "convex/values";

export const createUser = internalMutation({
  args: {
    method: v.object({
      name: v.literal("usernamePassword"),
      profile: v.object({}),
    }),
  },
  returns: v.id("users"),
  handler: async (ctx) => {
    // Not activated until the key sent to the account's email address is
    // entered. accounts.register adds the email address in the same transaction.
    return await ctx.db.insert("users", { activated: false });
  },
});
