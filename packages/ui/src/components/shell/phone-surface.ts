import type { Tool } from "../../state/annotation-store";

/** State for the phone tool dock and its transient menus. */
export interface PhoneSurfaceState {
  readonly seeThrough: boolean;
  readonly menuId: string | null;
}

/** Events that change the dock or its open menu. */
export type PhoneSurfaceEvent =
  | { readonly type: "open-menu"; readonly id: string }
  | { readonly type: "close-menu" | "draft-started" }
  | { readonly type: "page-gesture" | "gesture-band"; readonly inBand: boolean }
  | { readonly type: "gesture-end" };

/** Initial phone surface state. */
export const PHONE_SURFACE_INITIAL: PhoneSurfaceState = { seeThrough: false, menuId: null };

/**
 * Applies a tool action or page gesture.
 * @param state The current dock state.
 * @param event The requested transition.
 * @returns The next dock state.
 */
export function phoneSurfaceReducer(state: PhoneSurfaceState, event: PhoneSurfaceEvent): PhoneSurfaceState {
  switch (event.type) {
    case "open-menu":
      return { ...state, menuId: event.id };
    case "close-menu":
    case "draft-started":
      return { ...state, menuId: null };
    case "page-gesture":
    case "gesture-band":
      return state.seeThrough === event.inBand ? state : { ...state, seeThrough: event.inBand };
    case "gesture-end":
      return { ...state, seeThrough: false };
  }
}

/**
 * Measures the dock overlap inside the viewport.
 * @param bottom Bottom edge of the viewport.
 * @param barTop Top edge of the bar.
 * @returns Reserved pixels, including the gaps between surfaces.
 */
export function phoneChromeHeight(bottom: number, barTop: number): number {
  return Math.max(0, bottom - barTop);
}

/**
 * @param base Page layout padding in pixels.
 * @param chrome Measured overlay inset in CSS units.
 * @returns Combined bottom padding.
 */
export function phoneBottomPadding(base: number, chrome = "var(--phone-chrome-bottom, 0px)"): string {
  return `calc(${base}px + ${chrome})`;
}

/**
 * Resolves the effect of tapping a menu key.
 * @param menuOpen Whether the owning menu is open.
 * @param rememberedTool The tool the key represents, if any.
 * @returns The tool to activate and whether to open the menu.
 */
export function menuKeyAction(menuOpen: boolean, rememberedTool?: Tool) {
  return { tool: menuOpen ? undefined : rememberedTool, open: !menuOpen };
}

/**
 * Resolves the effect of picking a tool row.
 * @param tool The chosen tool.
 * @returns The tool to activate and whether to keep the menu open.
 */
export function menuRowAction(tool: Tool) {
  return { tool, open: false };
}
