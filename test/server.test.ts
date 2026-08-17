import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";

import type { CliResult, DevBrowserRunner } from "../src/cli.js";
import { loadConfig, type ResolvedSession } from "../src/config.js";
import { createServer } from "../src/server.js";

type Call = {
  kind: "execute" | "command";
  script?: string;
  command?: string;
  session: ResolvedSession;
};

function fakeRunner(handler?: (call: Call) => CliResult | Promise<CliResult>): {
  runner: DevBrowserRunner;
  calls: Call[];
} {
  const calls: Call[] = [];
  const runner: DevBrowserRunner = {
    async execute(script, session) {
      const call: Call = { kind: "execute", script, session };
      calls.push(call);
      return handler?.(call) ?? { ok: true, exitCode: 0, stdout: "ok", stderr: "" };
    },
    async command(command, session) {
      const call: Call = { kind: "command", command, session };
      calls.push(call);
      return handler?.(call) ?? { ok: true, exitCode: 0, stdout: `${command} ok`, stderr: "" };
    },
  };
  return { runner, calls };
}

async function connectClient(runner: DevBrowserRunner) {
  const server = createServer({ config: loadConfig({}), runner });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0.0.0" });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return { client, server };
}

function textOf(result: unknown): string {
  if (!result || typeof result !== "object" || !("content" in result)) return "";
  const content = (result as { content?: Array<{ type?: string; text?: string }> }).content;
  if (!Array.isArray(content)) return "";
  return content
    .filter((part) => part.type === "text")
    .map((part) => part.text ?? "")
    .join("\n");
}

describe("MCP tools", () => {
  it("lists the expected tools", async () => {
    const { runner } = fakeRunner();
    const { client, server } = await connectClient(runner);
    const listed = await client.listTools();
    const names = listed.tools.map((tool) => tool.name).sort();
    expect(names).toEqual(
      [
        "dev_browser_browsers",
        "dev_browser_click",
        "dev_browser_close_page",
        "dev_browser_evaluate",
        "dev_browser_fill",
        "dev_browser_goto",
        "dev_browser_install",
        "dev_browser_list_pages",
        "dev_browser_page_open",
        "dev_browser_run",
        "dev_browser_screenshot",
        "dev_browser_snapshot",
        "dev_browser_status",
        "dev_browser_stop",
        "dev_browser_type",
        "dev_browser_wait_for_selector",
      ].sort(),
    );
    await server.close();
    await client.close();
  });

  it("runs a script through the CLI runner", async () => {
    const { runner, calls } = fakeRunner();
    const { client, server } = await connectClient(runner);
    const result = await client.callTool({
      name: "dev_browser_run",
      arguments: {
        script: 'console.log("hi")',
        headless: true,
        timeoutSeconds: 12,
      },
    });
    expect(result.isError).toBeFalsy();
    expect(textOf(result)).toBe("ok");
    expect(calls[0]).toMatchObject({
      kind: "execute",
      script: 'console.log("hi")',
      session: { headless: true, timeoutSeconds: 12 },
    });
    await server.close();
    await client.close();
  });

  it("builds a goto script for the named page", async () => {
    const { runner, calls } = fakeRunner();
    const { client, server } = await connectClient(runner);
    await client.callTool({
      name: "dev_browser_goto",
      arguments: { url: "https://example.com", pageName: "docs" },
    });
    expect(calls[0]?.script).toContain('browser.getPage("docs")');
    expect(calls[0]?.script).toContain("https://example.com");
    await server.close();
    await client.close();
  });

  it("rejects click without a target", async () => {
    const { runner, calls } = fakeRunner();
    const { client, server } = await connectClient(runner);
    const result = await client.callTool({
      name: "dev_browser_click",
      arguments: {},
    });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("selector or snapshotRef");
    expect(calls).toHaveLength(0);
    await server.close();
    await client.close();
  });

  it("maps status to the CLI command", async () => {
    const { runner, calls } = fakeRunner();
    const { client, server } = await connectClient(runner);
    const result = await client.callTool({ name: "dev_browser_status", arguments: {} });
    expect(textOf(result)).toBe("status ok");
    expect(calls[0]).toMatchObject({ kind: "command", command: "status" });
    await server.close();
    await client.close();
  });

  it("exposes the script API resource", async () => {
    const { runner } = fakeRunner();
    const { client, server } = await connectClient(runner);
    const resource = await client.readResource({ uri: "dev-browser://guide" });
    expect(resource.contents[0]).toMatchObject({ mimeType: "text/markdown" });
    const body = resource.contents[0];
    const text = body && "text" in body ? body.text : "";
    expect(text).toContain("browser.getPage");
    await server.close();
    await client.close();
  });

  it("surfaces CLI failures as tool errors", async () => {
    const { runner } = fakeRunner(() => ({
      ok: false,
      exitCode: 1,
      stdout: "",
      stderr: "TimeoutError: locator.click",
    }));
    const { client, server } = await connectClient(runner);
    const result = await client.callTool({
      name: "dev_browser_click",
      arguments: { selector: "button" },
    });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("TimeoutError");
    await server.close();
    await client.close();
  });
});
