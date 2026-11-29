import { parse } from "./keys";
import { ChevronDown, ChevronUp, LayoutGrid, RotateCcw, RotateCw, Trash2, ListChecks, X } from "lucide-react";
import type { Action } from "./action";
import type { ActionContext } from "./context";

/** @param ctx Current editor snapshot. @returns Page and organize actions. */
export function pagesActions(ctx: ActionContext): Action[] {
  const {
    mode,
    setMode,
    editable: open,
    target,
    actions,
    viewer,
    doc: { pages, selection },
  } = ctx;
  return [
    {
      id: "organize",
      title: mode === "organize" ? "Back to reading" : "Organize pages",
      menu: "Pages",
      group: 0,
      icon: LayoutGrid,
      enabled: open,
      run: () => setMode(mode === "organize" ? "read" : "organize"),
    },
    ...(
      [
        ["rotate-cw", "Rotate clockwise", RotateCw, 90],
        ["rotate-ccw", "Rotate counter-clockwise", RotateCcw, -90],
      ] as const
    ).map(([id, title, icon, degrees]) => ({
      id,
      title,
      icon,
      menu: "Pages" as const,
      group: 1,
      enabled: open && target.length > 0,
      run: () => actions.rotate(target, degrees),
    })),
    {
      id: "next-page",
      title: "Next page",
      menu: "Pages",
      group: 2,
      icon: ChevronDown,
      enabled: open && viewer.currentPage < pages.length - 1,
      run: () => viewer.goToPage(viewer.currentPage + 1),
    },
    {
      id: "previous-page",
      title: "Previous page",
      menu: "Pages",
      group: 2,
      icon: ChevronUp,
      enabled: open && viewer.currentPage > 0,
      run: () => viewer.goToPage(viewer.currentPage - 1),
    },
    {
      id: "delete-pages",
      title: "Delete selected pages",
      group: 0,
      icon: Trash2,
      when: "organize",
      keys: { key: "Delete" },
      aliases: [{ key: "Backspace" }],
      enabled: open && !ctx.inserting && selection.length > 0 && selection.length < pages.length,
      run: () => actions.remove(selection),
    },
    {
      id: "select-pages",
      title: "Select all pages",
      group: 0,
      icon: ListChecks,
      when: "organize",
      keys: parse("Mod+A"),
      enabled: open && !ctx.inserting,
      run: () => ctx.select(pages.map((p) => p.id)),
    },
    {
      id: "escape-organize",
      title: selection.length ? "Clear page selection" : "Back to reading",
      group: 0,
      icon: X,
      when: "organize",
      keys: { key: "Escape" },
      enabled: open && !ctx.inserting,
      run: () => (selection.length ? ctx.select([]) : setMode("read")),
    },
  ];
}
