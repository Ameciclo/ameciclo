import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  server: {
    host: true,
  },
  plugins: [
    cloudflare({ viteEnvironment: { name: "ssr" } }),
    tanstackStart({ srcDirectory: "app" }),
    react(),
    tailwindcss(),
    tsconfigPaths(),
  ],
  // O maplibre-gl 6 carrega o worker por `new URL(..., import.meta.url)`.
  // O otimizador de dependências do Vite não gera esse arquivo e o worker
  // falha com 504 no dev; fora do otimizador, o caminho real é servido.
  optimizeDeps: {
    exclude: ["maplibre-gl"],
  },
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (id.includes("node_modules")) {
            if (id.includes("react-map-gl") || id.includes("mapbox-gl")) {
              return "mapbox";
            }
          }
        },
      },
    },
  },
  resolve: {
    extensions: [".ts", ".tsx", ".js", ".jsx"],
  },
  ssr: {
    // CJS shims (module.exports = ...) need to be bundled for the
    // Cloudflare Workers runtime, which only understands ESM.
    noExternal: ["use-sync-external-store"],
  },
});
