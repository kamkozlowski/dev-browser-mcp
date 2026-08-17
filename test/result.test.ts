import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { isSafeTmpPath, parseJsonObject, screenshotResult, tmpRoot } from "../src/result.js";

describe("parseJsonObject", () => {
  it("parses a JSON object", () => {
    expect(parseJsonObject('{"path":"/tmp/a.png"}')).toEqual({ path: "/tmp/a.png" });
  });

  it("parses JSON after other stdout", () => {
    expect(parseJsonObject('hello\n{"path":"/tmp/a.png","url":"https://example.com"}')).toEqual({
      path: "/tmp/a.png",
      url: "https://example.com",
    });
  });
});

describe("isSafeTmpPath", () => {
  it("accepts files under ~/.dev-browser/tmp", () => {
    expect(isSafeTmpPath(join(tmpRoot(), "shot.png"))).toBe(true);
  });

  it("rejects paths outside the tmp dir", () => {
    expect(isSafeTmpPath("/etc/passwd")).toBe(false);
    expect(isSafeTmpPath(join(tmpRoot(), "..", "config.json"))).toBe(false);
  });
});

describe("screenshotResult", () => {
  it("does not attach files outside the tmp dir", async () => {
    const dir = await mkdtemp(join(tmpdir(), "dev-browser-mcp-"));
    const filePath = join(dir, "shot.png");
    await writeFile(filePath, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const result = await screenshotResult({
      ok: true,
      exitCode: 0,
      stdout: JSON.stringify({ path: filePath }),
      stderr: "",
    });
    expect(result.content).toHaveLength(1);
    expect(result.content[0]?.type).toBe("text");
  });
});
