import { defineConfig, devices } from "@playwright/test";

// Tests, their made-up histories and the browser agree on what a day is, on every machine.
process.env.TZ = "Europe/Berlin";

// Every worktree runs on its own port: PORT=5210 npm run e2e
const port = Number(process.env.PORT ?? 5199);

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: 3,
  reporter: "list",
  // Shared runners are slow, and one hiccup there must not hold back a release.
  timeout: process.env.CI ? 60_000 : 20_000,
  retries: process.env.CI ? 2 : 0,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx vite --port ${port} --strictPort`,
    port,
    reuseExistingServer: false,
  },
});
