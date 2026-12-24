import { defineConfig } from "vite";
import { PAGES, pageShell } from "./src/learn/shell.ts";

export default defineConfig({
  base: "./",
  plugins: [pageShell()],
  build: {
    target: "es2023",
    modulePreload: { polyfill: false },
    rollupOptions: { input: ["index.html", ...PAGES.map((p) => `${p.path}index.html`)] },
  },
});
