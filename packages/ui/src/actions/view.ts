import { parse } from "./keys";
import { Monitor, Moon, PanelLeft, PanelRight, Scan, Sun, ZoomIn, ZoomOut, type LucideIcon } from "lucide-react";
import type { Action } from "./action";
import type { ActionContext } from "./context";
import type { ThemePreference } from "../state/theme-store";
const THEMES: readonly (readonly [ThemePreference, string, LucideIcon])[] = [
  ["system", "Match system", Monitor],
  ["light", "Light", Sun],
  ["dark", "Dark", Moon],
];

/** @param ctx Current editor snapshot. @returns View actions in menu order. */
export function viewActions(ctx: ActionContext): Action[] {
  const { layout, editable: open, viewer, setTheme } = ctx;
  return [
    {
      id: "toggle-pages",
      title: layout.pagesOpen ? "Hide Pages panel" : "Show Pages panel",
      menu: "View",
      group: 0,
      icon: PanelLeft,
      keys: parse("Mod+B"),
      enabled: true,
      run: layout.togglePages,
    },
    {
      id: "toggle-properties",
      title: layout.propertiesOpen ? "Hide Properties panel" : "Show Properties panel",
      menu: "View",
      group: 0,
      icon: PanelRight,
      enabled: true,
      run: layout.toggleProperties,
    },
    {
      id: "zoom-in",
      title: "Zoom in",
      icon: ZoomIn,
      menu: "View",
      group: 1,
      enabled: open,
      run: () => viewer.zoomBy(1),
    },
    {
      id: "zoom-out",
      title: "Zoom out",
      icon: ZoomOut,
      menu: "View",
      group: 1,
      enabled: open,
      run: () => viewer.zoomBy(-1),
    },
    {
      id: "fit-width",
      title: "Fit width",
      icon: Scan,
      menu: "View",
      group: 1,
      enabled: open,
      run: () => viewer.setZoomMode({ kind: "fit-width" }),
    },
    {
      id: "fit-page",
      title: "Fit page",
      icon: Scan,
      menu: "View",
      group: 1,
      enabled: open,
      run: () => viewer.setZoomMode({ kind: "fit-page" }),
    },
    ...THEMES.map(([preference, name, icon]) => ({
      id: `theme-${preference}`,
      title: `Theme: ${name}`,
      menu: "View" as const,
      group: 2,
      icon,
      enabled: true,
      run: () => setTheme(preference),
    })),
  ];
}
