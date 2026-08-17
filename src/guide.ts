export const SERVER_INSTRUCTIONS = `You control a real browser through SawyerHood/dev-browser.

Prefer dev_browser_run for anything beyond a single click/fill/goto. Scripts run in a QuickJS sandbox (NOT Node.js): no require, import, fs, fetch, or process. You get a preconnected \`browser\` global and full Playwright Page objects.

Named pages from browser.getPage("name") persist across tool calls. Use descriptive names like "login" or "checkout". For unknown pages, snapshot first, then act with getByRef(ref) or a selector. Prefer waitUntil: "domcontentloaded" on local dev servers.

End scripts by console.log'ing only the state needed for the next decision.`;

export const SCRIPT_API_GUIDE = `# Dev Browser script API

Scripts execute in a QuickJS WASM sandbox, not Node.js. Top-level await works.

## Not available
- require() / import()
- process, fs, path, os
- fetch / WebSocket
- __dirname / __filename

## Globals
- browser.getPage(nameOrId) — get/create a named page, or attach by targetId from listPages()
- browser.newPage() — anonymous page, cleaned up when the script exits
- browser.listPages() — [{id, url, title, name}]
- browser.closePage(name)
- console.log/warn/error/info
- await saveScreenshot(buf, name) — writes ~/.dev-browser/tmp/<name>, returns path
- await writeFile(name, data) / await readFile(name) — same tmp dir only

Pages are Playwright Page objects: goto, click, fill, locator, evaluate, screenshot, waitForSelector, waitForURL, getByRole, getByRef, snapshotForAI, cua, domCua.

## Patterns

Unknown page:
\`\`\`javascript
const page = await browser.getPage("main");
const result = await page.snapshotForAI({ track: "main", timeout: 5000 });
console.log(result.full);
\`\`\`

Then act with the ref:
\`\`\`javascript
const page = await browser.getPage("main");
await page.getByRef("e12").click({ timeout: 5000 });
console.log((await page.snapshotForAI({ track: "main", timeout: 5000 })).incremental);
\`\`\`

Known selector:
\`\`\`javascript
const page = await browser.getPage("search");
await page.goto("https://example.com", { waitUntil: "domcontentloaded" });
await page.fill("input[name=q]", "hello");
await page.click("button[type=submit]");
console.log(JSON.stringify({ url: page.url(), title: await page.title() }, null, 2));
\`\`\`

Screenshot:
\`\`\`javascript
const page = await browser.getPage("main");
const path = await saveScreenshot(await page.screenshot(), "debug.png");
console.log(path);
\`\`\`

Vision (page.cua): screenshot, read the JPEG, click the same CSS pixels. Do not derive coordinates from a fullPage screenshot.

DOM ids (page.domCua): getVisibleDom() then click({ nodeId }). Ids are valid only for the latest snapshot of the current document.
`;
