import { resolveBundledDevBrowserBin } from "./bin.js";

export type ConnectMode = "auto" | string;

export type DevBrowserConfig = {
  bin: string;
  browser: string;
  headless: boolean;
  connect?: ConnectMode;
  ignoreHttpsErrors: boolean;
  timeoutSeconds: number;
  idleTimeout?: string;
};

export type SessionOverrides = {
  browser?: string;
  connect?: boolean | string;
  headless?: boolean;
  ignoreHttpsErrors?: boolean;
  timeoutSeconds?: number;
  idleTimeout?: string;
};

export type ResolvedSession = {
  bin: string;
  browser: string;
  headless: boolean;
  connect?: ConnectMode;
  ignoreHttpsErrors: boolean;
  timeoutSeconds: number;
  idleTimeout?: string;
};

function readEnv(env: NodeJS.ProcessEnv, name: string): string | undefined {
  const raw = env[name];
  if (!raw) return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function envFlag(env: NodeJS.ProcessEnv, name: string): boolean {
  const raw = readEnv(env, name)?.toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes";
}

function parseConnectEnv(raw: string | undefined): ConnectMode | undefined {
  if (!raw) return undefined;
  const value = raw.trim();
  if (!value) return undefined;
  const lower = value.toLowerCase();
  if (lower === "0" || lower === "false" || lower === "no" || lower === "off") {
    return undefined;
  }
  if (lower === "1" || lower === "true" || lower === "yes" || lower === "auto") {
    return "auto";
  }
  return value;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): DevBrowserConfig {
  const timeoutRaw = readEnv(env, "DEV_BROWSER_TIMEOUT");
  const timeoutSeconds = timeoutRaw ? Number.parseInt(timeoutRaw, 10) : 30;
  return {
    bin: readEnv(env, "DEV_BROWSER_BIN") ?? resolveBundledDevBrowserBin() ?? "dev-browser",
    browser: readEnv(env, "DEV_BROWSER_BROWSER") ?? readEnv(env, "DEV_BROWSER_NAME") ?? "default",
    headless: envFlag(env, "DEV_BROWSER_HEADLESS"),
    connect: parseConnectEnv(readEnv(env, "DEV_BROWSER_CONNECT")),
    ignoreHttpsErrors: envFlag(env, "DEV_BROWSER_IGNORE_HTTPS_ERRORS"),
    timeoutSeconds: Number.isFinite(timeoutSeconds) && timeoutSeconds > 0 ? timeoutSeconds : 30,
    idleTimeout: readEnv(env, "DEV_BROWSER_IDLE_TIMEOUT"),
  };
}

export function resolveSession(
  config: DevBrowserConfig,
  overrides: SessionOverrides = {},
): ResolvedSession {
  let connect = config.connect;
  if (overrides.connect === false) {
    connect = undefined;
  } else if (overrides.connect === true) {
    connect = "auto";
  } else if (typeof overrides.connect === "string") {
    const lower = overrides.connect.trim().toLowerCase();
    connect = lower === "auto" || lower === "true" || lower === "1" ? "auto" : overrides.connect.trim();
  }

  return {
    bin: config.bin,
    browser: overrides.browser ?? config.browser,
    headless: overrides.headless ?? config.headless,
    connect,
    ignoreHttpsErrors: overrides.ignoreHttpsErrors ?? config.ignoreHttpsErrors,
    timeoutSeconds: overrides.timeoutSeconds ?? config.timeoutSeconds,
    idleTimeout: overrides.idleTimeout ?? config.idleTimeout,
  };
}

export function buildExecuteArgs(session: ResolvedSession): string[] {
  const args = ["--browser", session.browser, "--timeout", String(session.timeoutSeconds)];
  if (session.connect === "auto") {
    args.push("--connect");
  } else if (session.connect) {
    args.push("--connect", session.connect);
  }
  if (session.headless) {
    args.push("--headless");
  }
  if (session.ignoreHttpsErrors) {
    args.push("--ignore-https-errors");
  }
  if (session.idleTimeout != null && session.idleTimeout !== "") {
    args.push("--idle-timeout", session.idleTimeout);
  }
  return args;
}

export function buildCommandArgs(
  command: "status" | "browsers" | "stop" | "install",
  session: ResolvedSession,
): string[] {
  const args: string[] = [];
  if (session.idleTimeout != null && session.idleTimeout !== "" && command !== "install" && command !== "stop") {
    args.push("--idle-timeout", session.idleTimeout);
  }
  args.push(command);
  return args;
}
