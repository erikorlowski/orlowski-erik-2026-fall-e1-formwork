/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as accounts from "../accounts.js";
import type * as activationEmail from "../activationEmail.js";
import type * as ai from "../ai.js";
import type * as aiUsage from "../aiUsage.js";
import type * as auth from "../auth.js";
import type * as catalog from "../catalog.js";
import type * as computers from "../computers.js";
import type * as lib_aiModel from "../lib/aiModel.js";
import type * as lib_aiPrompts from "../lib/aiPrompts.js";
import type * as lib_keys from "../lib/keys.js";
import type * as lib_secretBox from "../lib/secretBox.js";
import type * as lib_team from "../lib/team.js";
import type * as passwordReset from "../passwordReset.js";
import type * as teamApiKey from "../teamApiKey.js";
import type * as teams from "../teams.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  accounts: typeof accounts;
  activationEmail: typeof activationEmail;
  ai: typeof ai;
  aiUsage: typeof aiUsage;
  auth: typeof auth;
  catalog: typeof catalog;
  computers: typeof computers;
  "lib/aiModel": typeof lib_aiModel;
  "lib/aiPrompts": typeof lib_aiPrompts;
  "lib/keys": typeof lib_keys;
  "lib/secretBox": typeof lib_secretBox;
  "lib/team": typeof lib_team;
  passwordReset: typeof passwordReset;
  teamApiKey: typeof teamApiKey;
  teams: typeof teams;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  authPassword: import("@convex-dev/auth/components/password/_generated/component.js").ComponentApi<"authPassword">;
  authUsername: import("@convex-dev/auth/components/username/_generated/component.js").ComponentApi<"authUsername">;
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
};
