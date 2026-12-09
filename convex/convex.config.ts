import { defineApp } from "convex/server";
import { v } from "convex/values";
import auth from "@convex-dev/auth/convex.config.js";
import authPassword from "@convex-dev/auth/components/password/convex.config.js";
import authUsername from "@convex-dev/auth/components/username/convex.config.js";
import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";

const app = defineApp({
  env: {
    // No longer used: each Team's AI requests use the Anthropic API key the
    // Team saved (teamApiKey.ts), and a Team without one has no AI.
    ANTHROPIC_API_KEY: v.optional(v.string()),
    // Encrypts the Anthropic API keys teams save for themselves (teamApiKey.ts).
    // Any long random string; changing it makes the saved keys unreadable, so
    // teams would have to enter them again.
    TEAM_API_KEY_SECRET: v.optional(v.string()),
    // For emailing activation keys from a Gmail account. Without both, keys
    // are written to the deployment's logs instead (see activationEmail.ts).
    GMAIL_ADDRESS: v.optional(v.string()),
    // An app password for that account, not its real password.
    GMAIL_APP_PASSWORD: v.optional(v.string()),
  },
});
app.use(auth);
app.use(authPassword);
app.use(authUsername);
app.use(rateLimiter);
export default app;
