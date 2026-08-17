import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { resolveBundledDevBrowserBin, spawnInvocation } from "../src/bin.js";

describe("resolveBundledDevBrowserBin", () => {
  it("points at the local dev-browser package CLI", () => {
    const bin = resolveBundledDevBrowserBin();
    expect(bin).toBeDefined();
    expect(bin).toMatch(/dev-browser[/\\]bin[/\\]dev-browser\.js$/);
    expect(existsSync(bin!)).toBe(true);
  });
});

describe("spawnInvocation", () => {
  it("runs JS CLIs through the current Node executable", () => {
    expect(spawnInvocation("/tmp/dev-browser.js")).toEqual({
      command: process.execPath,
      args: ["/tmp/dev-browser.js"],
    });
  });

  it("spawns native binaries directly", () => {
    expect(spawnInvocation("/usr/local/bin/dev-browser")).toEqual({
      command: "/usr/local/bin/dev-browser",
      args: [],
    });
  });
});
