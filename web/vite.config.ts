import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  server: { port: 3000 },
  resolve: { tsconfigPaths: true },
  plugins: [
    // Builds Spock for Cloudflare Workers, and runs `vite dev` and
    // `vite preview` in Cloudflare's own runtime, so tests see what Visitors get.
    cloudflare({ viteEnvironment: { name: "ssr" } }),
    tanstackStart(),
    // React's plugin must come after Start's.
    viteReact(),
    tailwindcss(),
  ],
});
