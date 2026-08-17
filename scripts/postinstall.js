#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

function skipChromium() {
  const raw = process.env.DEV_BROWSER_SKIP_CHROMIUM?.trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes";
}

function bundledCli() {
  try {
    const require = createRequire(import.meta.url);
    return join(dirname(require.resolve("dev-browser/package.json")), "bin", "dev-browser.js");
  } catch {
    return undefined;
  }
}

function main() {
  if (skipChromium()) {
    return;
  }

  const bin = bundledCli();
  if (!bin) {
    console.warn("dev-browser is not installed; skipping Chromium setup.");
    return;
  }

  console.log("Installing Playwright Chromium for dev-browser...");
  const result = spawnSync(process.execPath, [bin, "install"], {
    stdio: "inherit",
    env: process.env,
  });

  if (result.error || (result.status != null && result.status !== 0)) {
    const detail = result.error?.message ?? `exit code ${result.status}`;
    console.warn(`Could not install Chromium (${detail}).`);
    console.warn("The MCP server will retry on first browser launch, or call the install tool.");
  }
}

main();
