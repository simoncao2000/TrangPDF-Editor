import type { Tool } from "../state/annotation-store";
import { PALETTE, type PaletteSlot } from "./tool-catalog";

/**
 * Returns the identity shared by a palette slot and its phone placement.
 * @param slot The palette slot.
 * @returns The tool or group identifier.
 */
export function phoneSlotId(slot: PaletteSlot) {
  return slot.kind === "tool" ? slot.tool : slot.name;
}

const FIXED_IDS = ["select", "Markup", "ink", "note"];
export const PHONE_FIXED = FIXED_IDS.flatMap((id) => PALETTE.filter((slot) => phoneSlotId(slot) === id));
export const PHONE_MORE = PALETTE.filter((slot) => !FIXED_IDS.includes(phoneSlotId(slot))).reverse();

/**
 * Updates the recent slot only for picks from the More column.
 * @param current The slot currently shown.
 * @param fromMore The slot picked from More, if any.
 * @returns The slot to show next.
 */
export function nextPhoneRecent(current: PaletteSlot | null, fromMore?: PaletteSlot): PaletteSlot | null {
  return fromMore && PHONE_MORE.includes(fromMore) ? fromMore : current;
}

/**
 * Keeps the active non-fixed tool reachable even if it was picked outside the dock.
 * @param tool The current tool.
 * @param recent The retained slot from the More menu.
 * @returns The active non-fixed slot or the retained slot.
 */
export function activePhoneRecent(tool: Tool, recent: PaletteSlot | null): PaletteSlot | null {
  return PHONE_MORE.find((slot) => (slot.kind === "tool" ? slot.tool === tool : slot.tools.includes(tool))) ?? recent;
}
