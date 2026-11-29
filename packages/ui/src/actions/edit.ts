import { parse } from "./keys";
import { Redo2, Search, Undo2 } from "lucide-react";
import type { ActionContext } from "./context";
import type { Action } from "./action";

/** @param ctx Current editor snapshot. @returns History and search actions. */
export function editActions(ctx: ActionContext): Action[] {
  const { undoLabel, redoLabel } = ctx.doc;
  return [
    {
      menu: "Edit",
      group: 0,
      id: "undo",
      title: undoLabel ? `Undo ${undoLabel.toLowerCase()}` : "Undo",
      icon: Undo2,
      enabled: ctx.editable && undoLabel !== null,
      keys: parse("Mod+Z"),
      run: ctx.actions.undo,
    },
    {
      menu: "Edit",
      group: 0,
      id: "redo",
      title: redoLabel ? `Redo ${redoLabel.toLowerCase()}` : "Redo",
      icon: Redo2,
      enabled: ctx.editable && redoLabel !== null,
      keys: parse("Mod+Shift+Z"),
      aliases: [parse("Mod+Y")],
      run: ctx.actions.redo,
    },
    {
      menu: "Edit",
      group: 1,
      id: "find",
      title: "Find…",
      icon: Search,
      keys: parse("Mod+K"),
      aliases: [parse("Mod+P")],
      reserve: true,
      enabled: true,
      run: () => ctx.showPalette(),
    },
    {
      group: 1,
      id: "commands",
      title: "Run a command…",
      icon: Search,
      keys: parse("Mod+Shift+P"),
      enabled: true,
      run: () => ctx.showPalette(">"),
    },
  ];
}
