// Pass 2 (kiro): tests that document UI defects. They are expected to FAIL until grok-2 fixes the UI.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ConsentForm } from "../src/ui/panels";

describe("DEFECTS (red until fixed)", () => {
  it("D1 U3: breakdown opens once; the open button must not re-send breakdown_open", () => {
    const desk = readFileSync(join(__dirname, "../src/ui/Desk.tsx"), "utf8");
    // Today the button stays enabled and labelled 'Hide' while it only re-sends the event.
    const btn = /<button type="button" onClick=\{onBreakdown\}[^>]*>/.exec(desk)?.[0] ?? "";
    expect(btn).toMatch(/disabled=\{[^}]*showGroups/);
  });
  it("D2 F-E7: moves announce the new counts (a polite live region exists on the build desk)", () => {
    const desk = readFileSync(join(__dirname, "../src/ui/Desk.tsx"), "utf8");
    expect(desk).toMatch(/aria-live="polite"/);
  });
  it("D3 F-E7: consent form tells the user why it did not proceed when the box is unchecked", () => {
    const html = renderToStaticMarkup(createElement(ConsentForm, { inviteHint: null, notice: null, onAccept: () => undefined, onDecline: () => undefined }));
    // Attribute order is React's choice (it renders required before name), so check the agree input as a whole.
    const agree = (html.match(/<input[^>]*>/g) ?? []).find((tag) => tag.includes('name="agree"')) ?? "";
    expect(/\brequired\b/.test(agree)).toBe(true);
  });
  it("D4 U3: breakdown control is hidden or disabled once the case is committed", () => {
    const desk = readFileSync(join(__dirname, "../src/ui/Desk.tsx"), "utf8");
    const btn = /view\.breakdownStartsClosed \? \(\s*<button[^>]*>/.exec(desk)?.[0] ?? "";
    expect(btn).toMatch(/locked/);
  });
});
