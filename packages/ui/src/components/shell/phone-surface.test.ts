import { expect, it } from "bun:test";
import {
  groupKeyPlan,
  phoneBottomPadding,
  phoneChromeHeight,
  PHONE_SURFACE_INITIAL,
  phoneSurfaceReducer,
  toolPopoverLeft,
} from "./phone-surface";

it("closes the dock popover when a tool is picked or a text draft starts", () => {
  const open = phoneSurfaceReducer(PHONE_SURFACE_INITIAL, { type: "open-menu", id: "Markup" });
  expect(open.menuId).toBe("Markup");
  expect(phoneSurfaceReducer(open, { type: "close-menu" }).menuId).toBeNull();
  expect(phoneSurfaceReducer(open, { type: "pick-tool" }).menuId).toBeNull();
  expect(phoneSurfaceReducer(open, { type: "draft-started" }).menuId).toBeNull();
});

it("reserves the tool dock with its bottom gap", () => {
  expect(phoneChromeHeight(600, 532)).toBe(68);
  expect(phoneBottomPadding(8, "68px")).toBe("calc(8px + 68px)");
});

it("fades within the gesture band and restores on exit or release", () => {
  const start = phoneSurfaceReducer(PHONE_SURFACE_INITIAL, { type: "page-gesture", inBand: true });
  expect(start.seeThrough).toBe(true);
  const outside = phoneSurfaceReducer(start, { type: "gesture-band", inBand: false });
  expect(outside.seeThrough).toBe(false);
  const inside = phoneSurfaceReducer(outside, { type: "gesture-band", inBand: true });
  expect(inside.seeThrough).toBe(true);
  expect(phoneSurfaceReducer(inside, { type: "gesture-end" }).seeThrough).toBe(false);
});

it("activates the remembered markup tool before toggling its popover", () => {
  expect(groupKeyPlan(false, false)).toEqual({ pick: true, openMenu: false });
  expect(groupKeyPlan(false, true)).toEqual({ pick: true, openMenu: false });
  expect(groupKeyPlan(true, false)).toEqual({ pick: false, openMenu: true });
  expect(groupKeyPlan(true, true)).toEqual({ pick: false, openMenu: false });
});

it("can still open the Shapes menu on the first tap", () => {
  expect(groupKeyPlan(false, false, true)).toEqual({ pick: true, openMenu: true });
});

/** Checks the centered position and both viewport boundaries. @returns Nothing. */
function checkToolPopoverPosition() {
  expect(toolPopoverLeft(195, 244, 390, 8)).toBe(73);
  expect(toolPopoverLeft(52, 244, 390, 8)).toBe(8);
  expect(toolPopoverLeft(338, 244, 390, 8)).toBe(138);
}

it("centres a tool popover when it fits and clamps it near either edge", checkToolPopoverPosition);
