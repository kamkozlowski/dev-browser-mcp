import { homedir } from "node:os";
import { extname, resolve as resolvePath } from "node:path";
import { readFile } from "node:fs/promises";

import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

import type { CliResult } from "./cli.js";

const MAX_SCREENSHOT_BYTES = 8 * 1024 * 1024;

export function formatCliResult(result: CliResult): string {
  const parts: string[] = [];
  if (result.stdout.trim()) parts.push(result.stdout.trimEnd());
  if (result.stderr.trim()) {
    parts.push(parts.length ? `stderr:\n${result.stderr.trimEnd()}` : result.stderr.trimEnd());
  }
  if (!parts.length) {
    parts.push(result.ok ? "(no output)" : `dev-browser exited with code ${result.exitCode}`);
  }
  return parts.join("\n\n");
}

export function textResult(result: CliResult): CallToolResult {
  return {
    content: [{ type: "text", text: formatCliResult(result) }],
    isError: !result.ok,
  };
}

export function parseJsonObject(text: string): Record<string, unknown> | undefined {
  const trimmed = text.trim();
  if (!trimmed) return undefined;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const match = trimmed.match(/\{[\s\S]*\}\s*$/);
    if (!match) return undefined;
    try {
      const parsed: unknown = JSON.parse(match[0]);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function tmpRoot(): string {
  return resolvePath(homedir(), ".dev-browser", "tmp");
}

export function isSafeTmpPath(filePath: string): boolean {
  const resolved = resolvePath(filePath);
  const root = tmpRoot();
  return resolved === root || resolved.startsWith(`${root}/`) || resolved.startsWith(`${root}\\`);
}

export function mimeFromPath(filePath: string): string {
  const ext = extname(filePath).toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  return "image/png";
}

export async function screenshotResult(result: CliResult): Promise<CallToolResult> {
  const parsed = parseJsonObject(result.stdout);
  const filePath = typeof parsed?.path === "string" ? parsed.path : undefined;
  const content: CallToolResult["content"] = [{ type: "text", text: formatCliResult(result) }];

  if (result.ok && filePath && isSafeTmpPath(filePath)) {
    try {
      const bytes = await readFile(filePath);
      if (bytes.byteLength > 0 && bytes.byteLength <= MAX_SCREENSHOT_BYTES) {
        content.push({
          type: "image",
          data: bytes.toString("base64"),
          mimeType: mimeFromPath(filePath),
        });
      }
    } catch {
      // Keep the text result even if the image cannot be attached.
    }
  }

  return { content, isError: !result.ok };
}
