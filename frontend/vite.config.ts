import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import { guideArticlesPlugin } from "./tooling/guide-plugin.ts";

export default defineConfig(({ mode }) => {
  // Empty prefix: this one is read by the dev server itself, not inlined into
  // the client bundle, so it deliberately has no VITE_ prefix.
  const { API_PROXY_TARGET } = loadEnv(mode, process.cwd(), "");

  return {
    // SELIA_POSTHOG_* are the deploy env names (set on Railway); exposing that
    // narrow prefix lets the same names reach the bundle without a VITE_ alias.
    // Keep the prefix narrow — anything matching it is inlined into public JS.
    envPrefix: ["VITE_", "SELIA_POSTHOG_"],
    plugins: [guideArticlesPlugin(), react(), tailwindcss()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    server: {
      // Fixed port so the Logto redirect URI (http://localhost:5180/callback)
      // stays stable. 5180 to avoid clashing with other Vite apps on 5173.
      port: 5180,
      strictPort: true,
      proxy: {
        // Same-origin API access in dev — no CORS needed. The backend serves
        // the API under /api (matching the co-shipped image), so forward as-is.
        // Override API_PROXY_TARGET (+ the backend's PORT) when something else
        // on the machine already owns port 3000.
        "/api": {
          target: API_PROXY_TARGET || "http://localhost:3000",
          changeOrigin: true,
        },
        "/ws": {
          target: API_PROXY_TARGET || "http://localhost:3000",
          changeOrigin: true,
          ws: true,
        },
      },
    },
  };
});
