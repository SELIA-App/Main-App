import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

export default defineConfig({
  plugins: [react(), tailwindcss()],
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
      // Same-origin API access in dev — no CORS needed. The backend serves the
      // API under /api (matching the co-shipped image), so forward as-is.
      "/api": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },
    },
  },
});
