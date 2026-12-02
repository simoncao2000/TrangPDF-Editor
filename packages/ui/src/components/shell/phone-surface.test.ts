import { expect, it } from "bun:test";
import {
  menuKeyAction,
  menuRowAction,
  phoneBottomPadding,
  phoneChromeHeight,
  PHONE_SURFACE_INITIAL,
  phoneSurfaceReducer,
} from "./phone-surface";

it("closes the dock menu on dismissal or a text draft", () => {
  const open = phoneSurfaceReducer(PHONE_SURFACE_INITIAL, { type: "open-menu", id: "Markup" });
  expect(open.menuId).toBe("Markup");
  expect(phoneSurfaceReducer(open, { type: "close-menu" }).menuId).toBeNull();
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

/** @returns Nothing. */
function opensAndActivates() {
  expect(menuKeyAction(false, "highlight")).toEqual({ tool: "highlight", open: true });
}
it("opens an unpressed key's menu and activates its remembered tool on the first tap", opensAndActivates);

/** @returns Nothing. */
function closesOnRepeatTap() {
  expect(menuKeyAction(true, "highlight")).toEqual({ tool: undefined, open: false });
}
it("closes the same key's menu on the next tap", closesOnRepeatTap);

/** @returns Nothing. */
function picksAndCloses() {
  expect(menuRowAction("underline")).toEqual({ tool: "underline", open: false });
}
it("activates the selected row and closes the menu", picksAndCloses);
