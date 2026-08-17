import { randomBytes } from "node:crypto";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { DevBrowserRunner } from "./cli.js";
import {
  loadConfig,
  resolveSession,
  type DevBrowserConfig,
  type SessionOverrides,
} from "./config.js";
import { SCRIPT_API_GUIDE, SERVER_INSTRUCTIONS } from "./guide.js";
import { screenshotResult, textResult } from "./result.js";
import {
  clickScript,
  closePageScript,
  DEFAULT_PAGE_NAME,
  evaluateScript,
  fillScript,
  getPageScript,
  gotoScript,
  listPagesScript,
  screenshotScript,
  snapshotScript,
  typeScript,
  waitForSelectorScript,
} from "./scripts.js";

const sessionFields = {
  browser: z
    .string()
    .min(1)
    .optional()
    .describe("Named daemon-managed browser instance. Default: DEV_BROWSER_BROWSER or 'default'."),
  connect: z
    .union([z.boolean(), z.string().min(1)])
    .optional()
    .describe(
      "Attach to a running Chrome instance. true/auto-discover, or a CDP URL like http://localhost:9222.",
    ),
  headless: z.boolean().optional().describe("Launch daemon Chromium without a window."),
  ignoreHttpsErrors: z
    .boolean()
    .optional()
    .describe("Ignore HTTPS certificate errors for daemon-launched Chromium."),
  timeoutSeconds: z
    .number()
    .int()
    .positive()
    .optional()
    .describe("Script execution timeout in seconds. Default: 30."),
};

const pageSessionFields = {
  pageName: z
    .string()
    .min(1)
    .optional()
    .describe('Named page to reuse across calls. Default: "main".'),
  ...sessionFields,
};

function sessionOverrides(args: {
  browser?: string;
  connect?: boolean | string;
  headless?: boolean;
  ignoreHttpsErrors?: boolean;
  timeoutSeconds?: number;
}): SessionOverrides {
  return {
    browser: args.browser,
    connect: args.connect,
    headless: args.headless,
    ignoreHttpsErrors: args.ignoreHttpsErrors,
    timeoutSeconds: args.timeoutSeconds,
  };
}

function pageName(value: string | undefined): string {
  return value && value.trim() ? value.trim() : DEFAULT_PAGE_NAME;
}

const RUN_DESCRIPTION = `Run a sandboxed JavaScript script against a persistent browser (SawyerHood/dev-browser).

This is the main tool. Prefer it whenever you need more than a single navigation/click/fill.

Sandbox is QuickJS, not Node.js: no require/import/fs/fetch/process. Available:
  browser.getPage(nameOrId), browser.newPage(), browser.listPages(), browser.closePage(name)
  saveScreenshot(buf, name), writeFile(name, data), readFile(name), console.*, setTimeout
Pages are Playwright Page objects (goto, click, fill, locator, evaluate, screenshot,
snapshotForAI, getByRef, getByRole, waitForSelector, waitForURL, cua, domCua).

Write small scripts. Named pages persist. End with console.log of the next-decision state.
On local dev servers use { waitUntil: "domcontentloaded" }.`;

export type CreateServerOptions = {
  config?: DevBrowserConfig;
  runner: DevBrowserRunner;
};

export function createServer(options: CreateServerOptions): McpServer {
  const config = options.config ?? loadConfig();
  const { runner } = options;

  const server = new McpServer(
    {
      name: "dev-browser",
      version: "0.1.0",
      title: "Dev Browser",
      description: "SawyerHood/dev-browser automation via sandboxed Playwright scripts",
    },
    { instructions: SERVER_INSTRUCTIONS },
  );

  const execute = (script: string, overrides: SessionOverrides) =>
    runner.execute(script, resolveSession(config, overrides));

  server.registerResource(
    "script-api",
    "dev-browser://guide",
    {
      title: "Dev Browser script API",
      description: "Sandbox globals, Playwright helpers, and recommended script patterns.",
      mimeType: "text/markdown",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: SCRIPT_API_GUIDE,
        },
      ],
    }),
  );

  server.registerTool(
    "dev_browser_run",
    {
      title: "Run browser script",
      description: RUN_DESCRIPTION,
      inputSchema: {
        script: z.string().min(1).describe("JavaScript to run in the QuickJS sandbox."),
        ...sessionFields,
      },
    },
    async ({ script, ...session }) => textResult(await execute(script, sessionOverrides(session))),
  );

  server.registerTool(
    "dev_browser_list_pages",
    {
      title: "List pages",
      description: "List named pages and open browser tabs: [{id, url, title, name}].",
      inputSchema: sessionFields,
      annotations: { readOnlyHint: true },
    },
    async (session) => textResult(await execute(listPagesScript(), sessionOverrides(session))),
  );

  server.registerTool(
    "dev_browser_page_open",
    {
      title: "Open named page",
      description:
        "Get or create a named page (or attach to a tab by targetId from list_pages) and return url/title.",
      inputSchema: {
        name: z.string().min(1).describe("Page name, or a targetId from list_pages."),
        ...sessionFields,
      },
    },
    async ({ name, ...session }) =>
      textResult(await execute(getPageScript(name), sessionOverrides(session))),
  );

  server.registerTool(
    "dev_browser_close_page",
    {
      title: "Close named page",
      description: "Close and unregister a named page.",
      inputSchema: {
        name: z.string().min(1).describe("Named page to close."),
        ...sessionFields,
      },
    },
    async ({ name, ...session }) =>
      textResult(await execute(closePageScript(name), sessionOverrides(session))),
  );

  server.registerTool(
    "dev_browser_goto",
    {
      title: "Navigate",
      description: "Navigate a named page to a URL. Prefer waitUntil=domcontentloaded for local dev servers.",
      inputSchema: {
        url: z.string().min(1).describe("URL to open."),
        waitUntil: z
          .enum(["load", "domcontentloaded", "networkidle", "commit"])
          .optional()
          .describe('Playwright waitUntil. Default: "domcontentloaded".'),
        timeoutMs: z.number().int().positive().optional().describe("Navigation timeout in milliseconds."),
        ...pageSessionFields,
      },
    },
    async ({ url, waitUntil, timeoutMs, pageName: name, ...session }) =>
      textResult(
        await execute(
          gotoScript({ pageName: pageName(name), url, waitUntil, timeoutMs }),
          sessionOverrides(session),
        ),
      ),
  );

  server.registerTool(
    "dev_browser_snapshot",
    {
      title: "AI snapshot",
      description:
        "Return an AI-friendly accessibility snapshot. Use refs like e12 with getByRef in a later run, or pass snapshotRef to click/fill/type.",
      inputSchema: {
        track: z.string().min(1).optional().describe("Snapshot track id for incremental diffs."),
        depth: z.number().int().positive().optional().describe("Snapshot depth."),
        timeoutMs: z.number().int().positive().optional().describe("Snapshot timeout. Default: 5000."),
        ...pageSessionFields,
      },
      annotations: { readOnlyHint: true },
    },
    async ({ track, depth, timeoutMs, pageName: name, ...session }) => {
      const resolvedName = pageName(name);
      return textResult(
        await execute(
          snapshotScript({
            pageName: resolvedName,
            track: track ?? resolvedName,
            depth,
            timeoutMs,
          }),
          sessionOverrides(session),
        ),
      );
    },
  );

  server.registerTool(
    "dev_browser_screenshot",
    {
      title: "Screenshot",
      description:
        "Take a PNG screenshot of a named page and return the image plus the saved path under ~/.dev-browser/tmp/.",
      inputSchema: {
        fullPage: z.boolean().optional().describe("Capture the full scrollable page. Default: false."),
        ...pageSessionFields,
      },
      annotations: { readOnlyHint: true },
    },
    async ({ fullPage, pageName: name, ...session }) => {
      const fileName = `mcp-${Date.now()}-${randomBytes(4).toString("hex")}.png`;
      const result = await execute(
        screenshotScript({ pageName: pageName(name), fileName, fullPage }),
        sessionOverrides(session),
      );
      return screenshotResult(result);
    },
  );

  server.registerTool(
    "dev_browser_click",
    {
      title: "Click",
      description: "Click an element by CSS selector or snapshotRef from dev_browser_snapshot (e.g. e12).",
      inputSchema: {
        selector: z.string().min(1).optional().describe("CSS selector."),
        snapshotRef: z.string().min(1).optional().describe("Ref from snapshotForAI, such as e12."),
        timeoutMs: z.number().int().positive().optional(),
        ...pageSessionFields,
      },
    },
    async ({ selector, snapshotRef, timeoutMs, pageName: name, ...session }) => {
      if (!selector && !snapshotRef) {
        return {
          content: [{ type: "text", text: "Provide selector or snapshotRef." }],
          isError: true,
        };
      }
      return textResult(
        await execute(
          clickScript({ pageName: pageName(name), selector, snapshotRef, timeoutMs }),
          sessionOverrides(session),
        ),
      );
    },
  );

  server.registerTool(
    "dev_browser_fill",
    {
      title: "Fill",
      description: "Fill an input by CSS selector or snapshotRef. Replaces existing value.",
      inputSchema: {
        value: z.string().describe("Text to fill."),
        selector: z.string().min(1).optional().describe("CSS selector."),
        snapshotRef: z.string().min(1).optional().describe("Ref from snapshotForAI, such as e12."),
        timeoutMs: z.number().int().positive().optional(),
        ...pageSessionFields,
      },
    },
    async ({ value, selector, snapshotRef, timeoutMs, pageName: name, ...session }) => {
      if (!selector && !snapshotRef) {
        return {
          content: [{ type: "text", text: "Provide selector or snapshotRef." }],
          isError: true,
        };
      }
      return textResult(
        await execute(
          fillScript({ pageName: pageName(name), value, selector, snapshotRef, timeoutMs }),
          sessionOverrides(session),
        ),
      );
    },
  );

  server.registerTool(
    "dev_browser_type",
    {
      title: "Type",
      description: "Type into an element character by character, by CSS selector or snapshotRef.",
      inputSchema: {
        text: z.string().describe("Text to type."),
        selector: z.string().min(1).optional().describe("CSS selector."),
        snapshotRef: z.string().min(1).optional().describe("Ref from snapshotForAI, such as e12."),
        timeoutMs: z.number().int().positive().optional(),
        ...pageSessionFields,
      },
    },
    async ({ text, selector, snapshotRef, timeoutMs, pageName: name, ...session }) => {
      if (!selector && !snapshotRef) {
        return {
          content: [{ type: "text", text: "Provide selector or snapshotRef." }],
          isError: true,
        };
      }
      return textResult(
        await execute(
          typeScript({ pageName: pageName(name), text, selector, snapshotRef, timeoutMs }),
          sessionOverrides(session),
        ),
      );
    },
  );

  server.registerTool(
    "dev_browser_evaluate",
    {
      title: "Evaluate JavaScript",
      description: "Evaluate JavaScript in the page. Pass a browser-side expression or statements.",
      inputSchema: {
        code: z.string().min(1).describe("JavaScript to eval in the page context."),
        ...pageSessionFields,
      },
    },
    async ({ code, pageName: name, ...session }) =>
      textResult(
        await execute(evaluateScript({ pageName: pageName(name), code }), sessionOverrides(session)),
      ),
  );

  server.registerTool(
    "dev_browser_wait_for_selector",
    {
      title: "Wait for selector",
      description: "Wait until a selector reaches the given state on a named page.",
      inputSchema: {
        selector: z.string().min(1).describe("CSS selector."),
        state: z.enum(["attached", "detached", "visible", "hidden"]).optional(),
        timeoutMs: z.number().int().positive().optional().describe("Wait timeout. Default: 10000."),
        ...pageSessionFields,
      },
    },
    async ({ selector, state, timeoutMs, pageName: name, ...session }) =>
      textResult(
        await execute(
          waitForSelectorScript({ pageName: pageName(name), selector, state, timeoutMs }),
          sessionOverrides(session),
        ),
      ),
  );

  server.registerTool(
    "dev_browser_status",
    {
      title: "Daemon status",
      description: "Show the dev-browser daemon status, idle timeout, and managed browsers.",
      annotations: { readOnlyHint: true },
    },
    async () => textResult(await runner.command("status", resolveSession(config))),
  );

  server.registerTool(
    "dev_browser_browsers",
    {
      title: "List browsers",
      description: "List daemon-managed browser instances and their named pages.",
      annotations: { readOnlyHint: true },
    },
    async () => textResult(await runner.command("browsers", resolveSession(config))),
  );

  server.registerTool(
    "dev_browser_stop",
    {
      title: "Stop daemon",
      description: "Stop the dev-browser daemon and close every browser it launched.",
      annotations: { destructiveHint: true },
    },
    async () => textResult(await runner.command("stop", resolveSession(config))),
  );

  server.registerTool(
    "dev_browser_install",
    {
      title: "Install Chromium",
      description: "Install the Playwright Chromium build used by daemon-launched browsers.",
    },
    async () => textResult(await runner.command("install", resolveSession(config))),
  );

  return server;
}
