import { spawn } from "node:child_process";

import { spawnInvocation } from "./bin.js";
import {
  buildCommandArgs,
  buildExecuteArgs,
  type ResolvedSession,
} from "./config.js";

export type CliResult = {
  ok: boolean;
  exitCode: number;
  stdout: string;
  stderr: string;
};

export type SpawnCli = (
  bin: string,
  args: string[],
  input?: string,
  timeoutMs?: number,
) => Promise<CliResult>;

export type DevBrowserRunner = {
  execute(script: string, session: ResolvedSession): Promise<CliResult>;
  command(
    command: "status" | "browsers" | "stop" | "install",
    session: ResolvedSession,
  ): Promise<CliResult>;
};

export type CliRunnerOptions = {
  spawn?: SpawnCli;
  skipChromiumEnsure?: boolean;
};

const STARTUP_BUFFER_MS = 20_000;
const INSTALL_TIMEOUT_MS = 10 * 60_000;

export function looksLikeMissingChromium(result: CliResult): boolean {
  const text = `${result.stdout}\n${result.stderr}`.toLowerCase();
  return (
    text.includes("executable doesn't exist") ||
    text.includes("executable does not exist") ||
    (text.includes("browser") && text.includes("not found")) ||
    (text.includes("chromium") && (text.includes("install") || text.includes("missing"))) ||
    (text.includes("please run") && text.includes("playwright install"))
  );
}

function skipChromiumEnsure(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = env.DEV_BROWSER_SKIP_CHROMIUM?.trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes";
}

export function spawnCli(bin: string, args: string[], input?: string, timeoutMs?: number): Promise<CliResult> {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let settled = false;
    const invocation = spawnInvocation(bin);

    const child = spawn(invocation.command, [...invocation.args, ...args], {
      stdio: ["pipe", "pipe", "pipe"],
      env: process.env,
      windowsHide: true,
    });

    const finish = (result: CliResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const timer =
      timeoutMs != null
        ? setTimeout(() => {
            child.kill("SIGKILL");
            finish({
              ok: false,
              exitCode: 124,
              stdout,
              stderr: append(stderr, `Timed out after ${Math.round(timeoutMs / 1000)}s`),
            });
          }, timeoutMs)
        : undefined;

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });

    child.on("error", (error: NodeJS.ErrnoException) => {
      if (timer) clearTimeout(timer);
      const message =
        error.code === "ENOENT"
          ? `dev-browser CLI not found (${bin}). Run npm install in this package so the bundled dev-browser dependency is available, or set DEV_BROWSER_BIN.`
          : error.message;
      finish({ ok: false, exitCode: 127, stdout, stderr: append(stderr, message) });
    });

    child.on("close", (code) => {
      if (timer) clearTimeout(timer);
      const exitCode = code ?? 1;
      finish({ ok: exitCode === 0, exitCode, stdout, stderr });
    });

    if (input != null) {
      child.stdin.write(input);
    }
    child.stdin.end();
  });
}

function append(existing: string, extra: string): string {
  if (!existing) return extra;
  if (existing.endsWith("\n")) return existing + extra;
  return `${existing}\n${extra}`;
}

export function createCliRunner(options: CliRunnerOptions = {}): DevBrowserRunner {
  const run = options.spawn ?? spawnCli;
  let installAttempt: Promise<CliResult> | undefined;

  const ensureChromium = (session: ResolvedSession): Promise<CliResult> => {
    if (!installAttempt) {
      installAttempt = run(session.bin, ["install"], undefined, INSTALL_TIMEOUT_MS).then((result) => {
        if (!result.ok) installAttempt = undefined;
        return result;
      });
    }
    return installAttempt;
  };

  const shouldEnsure = (session: ResolvedSession) =>
    !options.skipChromiumEnsure && !skipChromiumEnsure() && session.connect == null;

  return {
    async execute(script, session) {
      const timeoutMs = session.timeoutSeconds * 1000 + STARTUP_BUFFER_MS;
      const args = buildExecuteArgs(session);
      let result = await run(session.bin, args, script, timeoutMs);
      if (!result.ok && shouldEnsure(session) && looksLikeMissingChromium(result)) {
        const installed = await ensureChromium(session);
        if (!installed.ok) {
          return {
            ok: false,
            exitCode: installed.exitCode,
            stdout: [installed.stdout, result.stdout].filter(Boolean).join("\n"),
            stderr: append(
              installed.stderr,
              `Failed to install Chromium automatically. Original error:\n${result.stderr}`.trim(),
            ),
          };
        }
        result = await run(session.bin, args, script, timeoutMs);
      }
      return result;
    },
    command(command, session) {
      return run(session.bin, buildCommandArgs(command, session), undefined, command === "install" ? INSTALL_TIMEOUT_MS : 60_000);
    },
  };
}
