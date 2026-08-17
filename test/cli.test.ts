import { describe, expect, it } from "vitest";

import { createCliRunner, looksLikeMissingChromium, type SpawnCli } from "../src/cli.js";
import type { ResolvedSession } from "../src/config.js";

const session: ResolvedSession = {
  bin: "/tmp/dev-browser.js",
  browser: "default",
  headless: true,
  ignoreHttpsErrors: false,
  timeoutSeconds: 30,
};

describe("looksLikeMissingChromium", () => {
  it("detects a missing Playwright executable", () => {
    expect(
      looksLikeMissingChromium({
        ok: false,
        exitCode: 1,
        stdout: "",
        stderr: "browserType.launch: Executable doesn't exist at /path/chromium",
      }),
    ).toBe(true);
  });

  it("ignores ordinary script errors", () => {
    expect(
      looksLikeMissingChromium({
        ok: false,
        exitCode: 1,
        stdout: "",
        stderr: "TimeoutError: locator.click: Timeout 5000ms exceeded.",
      }),
    ).toBe(false);
  });
});

describe("createCliRunner", () => {
  it("installs Chromium and retries when the executable is missing", async () => {
    const calls: string[][] = [];
    let executes = 0;
    const spawn: SpawnCli = async (_bin, args) => {
      calls.push(args);
      if (args[0] === "install") {
        return { ok: true, exitCode: 0, stdout: "installed", stderr: "" };
      }
      executes += 1;
      if (executes === 1) {
        return {
          ok: false,
          exitCode: 1,
          stdout: "",
          stderr: "Executable doesn't exist at chromium",
        };
      }
      return { ok: true, exitCode: 0, stdout: "ran", stderr: "" };
    };

    const result = await createCliRunner({ spawn }).execute("console.log(1)", session);
    expect(result).toEqual({ ok: true, exitCode: 0, stdout: "ran", stderr: "" });
    expect(calls[0]?.includes("--headless")).toBe(true);
    expect(calls[1]).toEqual(["install"]);
    expect(executes).toBe(2);
  });

  it("does not auto-install when attaching to Chrome", async () => {
    const calls: string[][] = [];
    const spawn: SpawnCli = async (_bin, args) => {
      calls.push(args);
      return {
        ok: false,
        exitCode: 1,
        stdout: "",
        stderr: "Executable doesn't exist at chromium",
      };
    };

    await createCliRunner({ spawn }).execute("console.log(1)", { ...session, connect: "auto" });
    expect(calls.some((args) => args[0] === "install")).toBe(false);
  });
});
