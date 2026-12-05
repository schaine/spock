import { defineConfig, devices } from "@playwright/test";

// Tests open Spock in a real browser and check only what a Visitor sees
// (seam approved by the Owner in spec #71).
export default defineConfig({
  testDir: "tests",
  // Loads the test database with known values before the tests run.
  globalSetup: "./tests/test-database.ts",
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://localhost:4173",
    trace: "off",
    launchOptions: {
      // Lets a machine with its own Chromium (a cloud session) skip the download.
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined,
    },
  },
  projects: [
    { name: "computer", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "npm run build && npm run preview -- --port 4173 --strictPort",
    // Spock reads the test database, not Spock's own (see README.md, "Running the tests").
    env: {
      VITE_SUPABASE_URL: process.env.SUPABASE_URL ?? "",
      VITE_SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY ?? "",
    },
    url: "http://localhost:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
