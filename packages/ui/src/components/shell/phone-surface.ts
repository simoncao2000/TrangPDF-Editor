/** State that keeps phone tool menus and cards mutually exclusive. */
export interface PhoneSurfaceState {
  readonly seeThrough: boolean;
  readonly menuId: string | null;
  readonly trayHidden: boolean;
  readonly trayCollapsed: boolean;
}

/** Events that change the visible phone tool surface. */
export type PhoneSurfaceEvent =
  | { readonly type: "open-menu"; readonly id: string }
  | { readonly type: "close-menu" }
  | { readonly type: "pick-tool" }
  | { readonly type: "tap-active-tool" }
  | { readonly type: "page-gesture"; readonly inBand?: boolean; readonly collapse?: boolean }
  | { readonly type: "gesture-band"; readonly inBand: boolean }
  | { readonly type: "gesture-end" }
  | { readonly type: "collapse" }
  | { readonly type: "expand" }
  | { readonly type: "tool-changed" }
  | { readonly type: "draft-started" };

/** Initial phone surface state. */
export const PHONE_SURFACE_INITIAL: PhoneSurfaceState = {
  seeThrough: false,
  menuId: null,
  trayHidden: false,
  trayCollapsed: false,
};

/**
 * Applies one toolbar or page gesture to the phone surface state.
 * @param state The current menu and tray state.
 * @param event The requested surface transition.
 * @returns The next state.
 */
export function phoneSurfaceReducer(state: PhoneSurfaceState, event: PhoneSurfaceEvent): PhoneSurfaceState {
  switch (event.type) {
    case "open-menu":
      return { ...state, menuId: event.id, trayHidden: false };
    case "close-menu":
      return { ...state, menuId: null, trayHidden: false };
    case "pick-tool":
      return { ...state, menuId: null, trayHidden: false, trayCollapsed: false };
    case "tap-active-tool":
      return { ...state, trayHidden: !state.trayHidden };
    case "page-gesture":
      return { ...state, trayCollapsed: state.trayCollapsed || event.collapse !== false, seeThrough: !!event.inBand };
    case "gesture-band":
      return state.seeThrough === event.inBand ? state : { ...state, seeThrough: event.inBand };
    case "gesture-end":
      return { ...state, seeThrough: false };
    case "collapse":
      return { ...state, trayCollapsed: true };
    case "expand":
      return { ...state, trayCollapsed: false };
    case "tool-changed":
      return { ...state, trayHidden: false, trayCollapsed: false };
    case "draft-started":
      return { ...state, menuId: null, trayHidden: false, trayCollapsed: true };
  }
}

/**
 * Reports whether the options tray can be shown for the current tool.
 * @param state The current phone surface state.
 * @param showTray Whether the toolbar is configured to show cards.
 * @param card The current tool or selected-content card identity.
 * @returns Whether the tray should be visible.
 */
export function isPhoneTrayVisible(state: PhoneSurfaceState, showTray: boolean, card: string): boolean {
  return showTray && !state.menuId && !state.trayHidden && card !== "select";
}

/**
 * Measures the overlap inside the viewport, which already ends above the tabs.
 * @param bottom Bottom edge of the viewport.
 * @param barTop Top edge of the bar.
 * @param trayTop Top edge of the card or chip when mounted.
 * @returns Reserved pixels, including the gaps between surfaces.
 */
export function phoneChromeHeight(bottom: number, barTop: number, trayTop?: number): number {
  return Math.max(0, bottom - Math.min(barTop, trayTop ?? barTop));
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
 * @returns Whether to select the remembered tool and whether the menu is open afterwards.
 */
export function groupKeyPlan(pressed: boolean, menuOpen: boolean): GroupKeyPlan {
  if (!pressed) return { pick: true, openMenu: true };
  return { pick: false, openMenu: !menuOpen };
}
