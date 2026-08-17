import { describe, expect, it } from "vitest";

import {
  clickScript,
  evaluateScript,
  fillScript,
  gotoScript,
  screenshotScript,
  snapshotScript,
} from "../src/scripts.js";

describe("script builders", () => {
  it("escapes user strings", () => {
    const script = gotoScript({
      pageName: 'main"; process.exit(1); //',
      url: 'https://example.com/"onclick',
    });
    expect(script).toContain('browser.getPage("main\\"; process.exit(1); //")');
    expect(script).toContain("https://example.com/\\\"onclick");
    expect(script).toContain('waitUntil: "domcontentloaded"');
  });

  it("clicks by snapshot ref", () => {
    const script = clickScript({ pageName: "checkout", snapshotRef: "e12" });
    expect(script).toContain('page.getByRef("e12")');
    expect(script).not.toContain("page.click(");
  });

  it("fills by selector", () => {
    const script = fillScript({ pageName: "login", selector: "#email", value: 'a"b' });
    expect(script).toContain('page.fill("#email", "a\\"b"');
  });

  it("snapshots with track and timeout", () => {
    const script = snapshotScript({ pageName: "main", track: "main", timeoutMs: 5000 });
    expect(script).toContain("page.snapshotForAI");
    expect(script).toContain('track: "main"');
  });

  it("saves screenshots through the sandbox helper", () => {
    const script = screenshotScript({ pageName: "main", fileName: "shot.png", fullPage: true });
    expect(script).toContain("saveScreenshot");
    expect(script).toContain("fullPage: true");
  });

  it("evaluates page code as a string argument", () => {
    const script = evaluateScript({ pageName: "main", code: "document.title" });
    expect(script).toContain("page.evaluate");
    expect(script).toContain('"document.title"');
  });
});
