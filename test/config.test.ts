import { describe, expect, it } from "vitest";

import {
  buildCommandArgs,
  buildExecuteArgs,
  loadConfig,
  resolveSession,
  type ResolvedSession,
} from "../src/config.js";

const baseSession: ResolvedSession = {
  bin: "dev-browser",
  browser: "default",
  headless: false,
  ignoreHttpsErrors: false,
  timeoutSeconds: 30,
};

describe("loadConfig", () => {
  it("defaults to the bundled CLI", () => {
    const config = loadConfig({});
    expect(config.bin).toMatch(/dev-browser[/\\]bin[/\\]dev-browser\.js$/);
    expect(config.browser).toBe("default");
    expect(config.headless).toBe(false);
    expect(config.connect).toBeUndefined();
    expect(config.ignoreHttpsErrors).toBe(false);
    expect(config.timeoutSeconds).toBe(30);
    expect(config.idleTimeout).toBeUndefined();
  });

  it("parses env flags and connect URLs", () => {
    const config = loadConfig({
      DEV_BROWSER_BIN: "/usr/local/bin/dev-browser",
      DEV_BROWSER_BROWSER: "shop",
      DEV_BROWSER_HEADLESS: "true",
      DEV_BROWSER_CONNECT: "http://localhost:9222",
      DEV_BROWSER_IGNORE_HTTPS_ERRORS: "1",
      DEV_BROWSER_TIMEOUT: "45",
      DEV_BROWSER_IDLE_TIMEOUT: "5m",
    });
    expect(config).toEqual({
      bin: "/usr/local/bin/dev-browser",
      browser: "shop",
      headless: true,
      connect: "http://localhost:9222",
      ignoreHttpsErrors: true,
      timeoutSeconds: 45,
      idleTimeout: "5m",
    });
  });

  it("treats DEV_BROWSER_CONNECT=auto as auto-discover", () => {
    expect(loadConfig({ DEV_BROWSER_CONNECT: "auto" }).connect).toBe("auto");
    expect(loadConfig({ DEV_BROWSER_CONNECT: "true" }).connect).toBe("auto");
    expect(loadConfig({ DEV_BROWSER_CONNECT: "false" }).connect).toBeUndefined();
  });
});

describe("resolveSession", () => {
  it("lets a tool call disable connect", () => {
    const session = resolveSession(
      { ...loadConfig({ DEV_BROWSER_CONNECT: "auto" }), bin: "dev-browser" },
      { connect: false, headless: true },
    );
    expect(session.connect).toBeUndefined();
    expect(session.headless).toBe(true);
  });

  it("promotes connect=true to auto", () => {
    const session = resolveSession(loadConfig({}), { connect: true });
    expect(session.connect).toBe("auto");
  });
});

describe("buildExecuteArgs", () => {
  it("passes browser and timeout", () => {
    expect(buildExecuteArgs(baseSession)).toEqual([
      "--browser",
      "default",
      "--timeout",
      "30",
    ]);
  });

  it("adds connect without a URL for auto-discover", () => {
    expect(buildExecuteArgs({ ...baseSession, connect: "auto" })).toEqual([
      "--browser",
      "default",
      "--timeout",
      "30",
      "--connect",
    ]);
  });

  it("adds connect URL, headless, https, and idle timeout", () => {
    expect(
      buildExecuteArgs({
        ...baseSession,
        browser: "app",
        connect: "http://127.0.0.1:9222",
        headless: true,
        ignoreHttpsErrors: true,
        idleTimeout: "5m",
        timeoutSeconds: 12,
      }),
    ).toEqual([
      "--browser",
      "app",
      "--timeout",
      "12",
      "--connect",
      "http://127.0.0.1:9222",
      "--headless",
      "--ignore-https-errors",
      "--idle-timeout",
      "5m",
    ]);
  });
});

describe("buildCommandArgs", () => {
  it("forwards idle timeout on status", () => {
    expect(buildCommandArgs("status", { ...baseSession, idleTimeout: "30s" })).toEqual([
      "--idle-timeout",
      "30s",
      "status",
    ]);
  });

  it("does not forward idle timeout on stop", () => {
    expect(buildCommandArgs("stop", { ...baseSession, idleTimeout: "30s" })).toEqual(["stop"]);
  });
});
