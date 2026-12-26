import { defineConfig } from "@playwright/test";
import path from "node:path";
import os from "node:os";
import fs from "node:fs";
const db = path.join(
  fs.mkdtempSync(path.join(os.tmpdir(), "arcanus-")),
  "scenarios.sqlite3",
);
export default defineConfig({
  testDir: "./tests",
  workers: 1,
  reporter: "list",
  timeout: 60000,
  use: {
    baseURL: "http://127.0.0.1:3000",
    launchOptions: { executablePath: process.env.ARC_CHROMIUM },
    reducedMotion: "reduce",
  },
  webServer: [
    {
      command:
        (process.env.ARC_PYTHON
          ? '"' + process.env.ARC_PYTHON + '"'
          : "python") +
        " -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log",
      cwd: "../backend",
      url: "http://127.0.0.1:8000/ready",
      env: { ARC_MODE: "demo", ARC_DEMO_DB: db },
    },
    {
      command:
        "node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3000",
      url: "http://127.0.0.1:3000",
      env: { NEXT_TELEMETRY_DISABLED: "1" },
    },
  ],
});
