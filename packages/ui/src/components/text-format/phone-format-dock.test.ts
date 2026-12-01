import { expect, it } from "bun:test";
import { phoneFormatDock, showPhoneFormatStrip, showPhoneParagraphStrip } from "./phone-format-dock";

it("shows the phone format strip once the phone draft is positioned", () => {
  expect(showPhoneFormatStrip(false, true)).toBe(true);
  expect(showPhoneFormatStrip(false, false)).toBe(false);
  expect(showPhoneFormatStrip(true, true)).toBe(false);
});

it("keeps the strip aligned as the keyboard hands off to its replacement", () => {
  expect(phoneFormatDock(300, null, false)).toBe(300);
  expect(phoneFormatDock(300, 300, false)).toBe(0);
  expect(phoneFormatDock(150, 300, false)).toBe(0);
  expect(phoneFormatDock(0, 300, false)).toBe(0);
  expect(phoneFormatDock(250, 300, true)).toBe(250);
});

it("shows the phone paragraph strip only for a selected paragraph on a coarse pointer", () => {
  expect(showPhoneParagraphStrip(true, "paragraph-1")).toBe(true);
  expect(showPhoneParagraphStrip(true, null)).toBe(false);
  expect(showPhoneParagraphStrip(false, "paragraph-1")).toBe(false);
  expect(showPhoneParagraphStrip(false, null)).toBe(false);
});
