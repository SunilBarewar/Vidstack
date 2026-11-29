import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Loads apps/web/.env*. `API_URL` has no `VITE_` prefix, so it stays out of the browser bundle.
  const env = loadEnv(mode, import.meta.dirname, "");
  const apiUrl = env.API_URL || "http://localhost:8000";

  return {
    plugins: [react(), tailwindcss()],
    // Resolve the `@/` alias from tsconfig `paths`.
    resolve: { tsconfigPaths: true },
    optimizeDeps: {
      // Video.js's player and its HLS element find each other through a shared context. Bundled
      // separately for development, each gets its own copy and the controls can't reach the video.
      exclude: ["@videojs/react", "@videojs/hlsjs-video"],
      // Their CommonJS dependency still needs bundling, so the browser can import it.
      include: ["@videojs/react > react-compiler-runtime"],
    },
    server: {
      // Send API calls to the API server, so the browser sees one origin and the
      // auth cookie is sent without any CORS setup.
      proxy: { "/api": apiUrl },
    },
  };
});
