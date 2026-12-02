// Build configuration for TanStack Start.
// The deployment wrapper wires the React, Tailwind, TanStack and Nitro plugins.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  tanstackStart: {
    // Use the custom server entry (src/server.ts) that wraps SSR errors.
    server: { entry: "server" },
  },
});
