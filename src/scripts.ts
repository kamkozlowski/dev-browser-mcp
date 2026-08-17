export const DEFAULT_PAGE_NAME = "main";

export type WaitUntil = "load" | "domcontentloaded" | "networkidle" | "commit";

export function jsString(value: string): string {
  return JSON.stringify(value);
}

export function listPagesScript(): string {
  return `const tabs = await browser.listPages();
console.log(JSON.stringify(tabs, null, 2));`;
}

export function getPageScript(pageName: string): string {
  return `const page = await browser.getPage(${jsString(pageName)});
console.log(JSON.stringify({
  url: page.url(),
  title: await page.title(),
}, null, 2));`;
}

export function closePageScript(pageName: string): string {
  return `await browser.closePage(${jsString(pageName)});
console.log(JSON.stringify({ closed: ${jsString(pageName)} }));`;
}

export function gotoScript(options: {
  pageName: string;
  url: string;
  waitUntil?: WaitUntil;
  timeoutMs?: number;
}): string {
  const waitUntil = options.waitUntil ?? "domcontentloaded";
  const timeout = options.timeoutMs ?? 30_000;
  return `const page = await browser.getPage(${jsString(options.pageName)});
await page.goto(${jsString(options.url)}, {
  waitUntil: ${jsString(waitUntil)},
  timeout: ${timeout},
});
console.log(JSON.stringify({
  url: page.url(),
  title: await page.title(),
}, null, 2));`;
}

export function snapshotScript(options: {
  pageName: string;
  track?: string;
  depth?: number;
  timeoutMs?: number;
}): string {
  const snapshotArgs: string[] = [];
  if (options.track) snapshotArgs.push(`track: ${jsString(options.track)}`);
  if (options.depth != null) snapshotArgs.push(`depth: ${options.depth}`);
  snapshotArgs.push(`timeout: ${options.timeoutMs ?? 5000}`);
  return `const page = await browser.getPage(${jsString(options.pageName)});
const result = await page.snapshotForAI({ ${snapshotArgs.join(", ")} });
console.log(result.full);
if (result.incremental) {
  console.log("--- incremental ---");
  console.log(result.incremental);
}
console.log("--- page ---");
console.log(JSON.stringify({
  url: page.url(),
  title: await page.title(),
}, null, 2));`;
}

export function screenshotScript(options: {
  pageName: string;
  fileName: string;
  fullPage?: boolean;
}): string {
  const screenshotOpts = options.fullPage ? "{ fullPage: true }" : "{}";
  return `const page = await browser.getPage(${jsString(options.pageName)});
const path = await saveScreenshot(await page.screenshot(${screenshotOpts}), ${jsString(options.fileName)});
console.log(JSON.stringify({
  path,
  url: page.url(),
  title: await page.title(),
}, null, 2));`;
}

export function clickScript(options: {
  pageName: string;
  selector?: string;
  snapshotRef?: string;
  timeoutMs?: number;
}): string {
  const timeout = options.timeoutMs ?? 5000;
  const action = options.snapshotRef
    ? `await page.getByRef(${jsString(options.snapshotRef)}).click({ timeout: ${timeout} });`
    : `await page.click(${jsString(options.selector ?? "")}, { timeout: ${timeout} });`;
  return `const page = await browser.getPage(${jsString(options.pageName)});
${action}
console.log(JSON.stringify({
  url: page.url(),
  title: await page.title(),
}, null, 2));`;
}

export function fillScript(options: {
  pageName: string;
  value: string;
  selector?: string;
  snapshotRef?: string;
  timeoutMs?: number;
}): string {
  const timeout = options.timeoutMs ?? 5000;
  const action = options.snapshotRef
    ? `await page.getByRef(${jsString(options.snapshotRef)}).fill(${jsString(options.value)}, { timeout: ${timeout} });`
    : `await page.fill(${jsString(options.selector ?? "")}, ${jsString(options.value)}, { timeout: ${timeout} });`;
  return `const page = await browser.getPage(${jsString(options.pageName)});
${action}
console.log(JSON.stringify({
  url: page.url(),
  title: await page.title(),
}, null, 2));`;
}

export function typeScript(options: {
  pageName: string;
  text: string;
  selector?: string;
  snapshotRef?: string;
  timeoutMs?: number;
}): string {
  const timeout = options.timeoutMs ?? 5000;
  const action = options.snapshotRef
    ? `await page.getByRef(${jsString(options.snapshotRef)}).click({ timeout: ${timeout} });
await page.keyboard.type(${jsString(options.text)});`
    : `await page.type(${jsString(options.selector ?? "")}, ${jsString(options.text)}, { timeout: ${timeout} });`;
  return `const page = await browser.getPage(${jsString(options.pageName)});
${action}
console.log(JSON.stringify({
  url: page.url(),
  title: await page.title(),
}, null, 2));`;
}

export function evaluateScript(options: { pageName: string; code: string }): string {
  return `const page = await browser.getPage(${jsString(options.pageName)});
const result = await page.evaluate((source) => (0, eval)(source), ${jsString(options.code)});
console.log(typeof result === "string" ? result : JSON.stringify(result, null, 2));`;
}

export function waitForSelectorScript(options: {
  pageName: string;
  selector: string;
  state?: "attached" | "detached" | "visible" | "hidden";
  timeoutMs?: number;
}): string {
  const timeout = options.timeoutMs ?? 10_000;
  const state = options.state ?? "visible";
  return `const page = await browser.getPage(${jsString(options.pageName)});
await page.waitForSelector(${jsString(options.selector)}, {
  state: ${jsString(state)},
  timeout: ${timeout},
});
console.log(JSON.stringify({
  url: page.url(),
  title: await page.title(),
}, null, 2));`;
}
