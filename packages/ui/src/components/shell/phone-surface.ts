/** State for the phone tool dock and its transient menus. */
export interface PhoneSurfaceState {
  readonly seeThrough: boolean;
  readonly menuId: string | null;
}

/** Events that change the dock or its open menu. */
export type PhoneSurfaceEvent =
  | { readonly type: "open-menu"; readonly id: string }
  | { readonly type: "close-menu" | "pick-tool" | "draft-started" }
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
    case "pick-tool":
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

/** What tapping a group key (Markup, Shapes) should do. */
export interface GroupKeyPlan {
  /** Whether to select the group's remembered tool first. */
  readonly pick: boolean;
  /** Whether the group's menu ends up open after the tap. */
  readonly openMenu: boolean;
}

/**
 * Decides the effect of tapping a group key so the key shows pressed as soon as its menu opens.
 * @param pressed Whether one of the group's tools is already active.
 * @param menuOpen Whether this group's menu is currently open.
 * @param openOnPick Whether this group opens its menu on activation.
 * @returns Whether to select the remembered tool and whether the menu is open afterwards.
 */
export function groupKeyPlan(pressed: boolean, menuOpen: boolean, openOnPick = false): GroupKeyPlan {
  if (!pressed) return { pick: true, openMenu: openOnPick };
  return { pick: false, openMenu: !menuOpen };
}

/**
 * Fits the popover in the viewport while keeping it centred on the key where space allows.
 * @param anchorCenter The key's centre in viewport pixels.
 * @param width The popover's width.
 * @param viewportWidth The available viewport width.
 * @param inset The minimum gap at each viewport edge.
 * @returns The popover's left edge in viewport pixels.
 */
export function toolPopoverLeft(anchorCenter: number, width: number, viewportWidth: number, inset: number): number {
  return Math.max(inset, Math.min(anchorCenter - width / 2, viewportWidth - width - inset));
}
