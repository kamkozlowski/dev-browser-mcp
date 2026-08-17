import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

export function resolveBundledDevBrowserBin(fromUrl: string = import.meta.url): string | undefined {
  try {
    const require = createRequire(fromUrl);
    const packageJson = require.resolve("dev-browser/package.json");
    const bin = join(dirname(packageJson), "bin", "dev-browser.js");
    return existsSync(bin) ? bin : undefined;
  } catch {
    return undefined;
  }
}

export function spawnInvocation(bin: string): { command: string; args: string[] } {
  if (bin.endsWith(".js") || bin.endsWith(".mjs") || bin.endsWith(".cjs")) {
    return { command: process.execPath, args: [bin] };
  }
  return { command: bin, args: [] };
}
