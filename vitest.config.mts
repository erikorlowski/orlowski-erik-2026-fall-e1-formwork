import fs from "node:fs";
import { defineConfig, type Plugin } from "vitest/config";

// Convex's bundler turns `import mod from "x.wasm"` into a compiled
// WebAssembly.Module. Convex Auth's password hashing (password-hash-wasm)
// relies on that, so tests need the same behavior.
function wasmModule(): Plugin {
  return {
    name: "wasm-as-module",
    enforce: "pre",
    load(id) {
      const file = id.split("?")[0];
      if (!file.endsWith(".wasm")) return null;
      const base64 = fs.readFileSync(file).toString("base64");
      return `const bytes = Uint8Array.from(atob(${JSON.stringify(base64)}), (c) => c.charCodeAt(0));
export default new WebAssembly.Module(bytes);`;
    },
  };
}

export default defineConfig({
  plugins: [wasmModule()],
  test: {
    environment: "edge-runtime",
    include: ["convex/**/*.test.ts"],
    // Set by Convex on a real deployment; Convex Auth checks token issuers against it.
    env: {
      CONVEX_CLOUD_URL: "https://test.convex.cloud",
      CONVEX_SITE_URL: "https://test.convex.site",
      // Encrypts the Teams' saved Anthropic API keys (the model is mocked in tests)
      TEAM_API_KEY_SECRET: "test secret for team api keys",
    },
    server: {
      // Convex Auth's test helpers ship as TypeScript with import.meta.glob, and
      // its password hashing imports .wasm, so Vitest has to transform these
      // packages rather than load them as external.
      deps: {
        inline: ["convex-test", "@convex-dev/auth", "@convex-dev/rate-limiter", "password-hash-wasm"],
      },
    },
  },
});
