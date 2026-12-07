import process from "node:process";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const API_TARGET = process.env.API_TARGET || "http://127.0.0.1:3001";

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist",
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          const path = id.replace(/\\/g, "/");
          if (path.includes("recharts") || path.includes("/d3-")) return "charts";
          if (path.includes("framer-motion") || path.includes("motion-dom")) return "motion";
          if (path.includes("react-router")) return "router";
          // Keep the whole React runtime together so no vendor↔react cycle appears.
          const reactRuntime = [
            "/node_modules/react/",
            "/node_modules/react-dom/",
            "/node_modules/scheduler/",
            "/node_modules/object-assign/",
            "/node_modules/use-sync-external-store/",
            "/node_modules/react-is/",
            "/node_modules/loose-envify/",
            "/node_modules/js-tokens/",
          ];
          if (reactRuntime.some((pkg) => path.includes(pkg))) return "react-vendor";
          return "vendor";
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: false,
    proxy: {
      "/api": {
        target: API_TARGET,
        changeOrigin: true,
      },
    },
  },
});
