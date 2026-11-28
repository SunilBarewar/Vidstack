import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Resolve the `@/` alias from tsconfig `paths`.
  resolve: { tsconfigPaths: true },
  server: {
    // Send API calls to the local API server, so the browser sees one origin and the
    // auth cookie is sent without any CORS setup.
    proxy: { "/api": "http://localhost:3000" },
  },
});
