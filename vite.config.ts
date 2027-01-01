import { defineConfig } from "vite";
import { PAGES, pageShell } from "./src/learn/shell.ts";
import { siteHeaders } from "./src/site-headers.ts";

export default defineConfig({
  base: "./",
  plugins: [pageShell(), siteHeaders()],
  build: {
    target: "es2023",
    modulePreload: { polyfill: false },
    rollupOptions: { input: ["index.html", ...PAGES.map((p) => `${p.path}index.html`)] },
  },
});
