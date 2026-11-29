import { parse } from "./keys";
import { Download, FileInput, FileOutput, FolderOpen, Save, SaveAll, X } from "lucide-react";
import type { Action } from "./action";
import type { ActionContext } from "./context";

/** @param ctx Current editor snapshot. @returns File actions in menu order. */
export function fileActions(ctx: ActionContext): Action[] {
  const { canSaveInPlace, actions, editable, doc } = ctx;
  const saveAsKeys = parse("Mod+Shift+S");
  const saveAs: Action = {
    menu: "File",
    group: 1,
    id: "save-as",
    title: "Save as…",
    icon: SaveAll,
    keys: saveAsKeys,
    reserve: true,
    enabled: editable,
    run: actions.saveAs,
  };
  return [
    {
      menu: "File",
      group: 0,
      id: "open",
      title: "Open…",
      icon: FolderOpen,
      keys: parse("Mod+O"),
      reserve: true,
      enabled: true,
      run: ctx.openFile,
    },
    {
      menu: "File",
      group: 1,
      id: "save",
      title: canSaveInPlace ? "Save" : "Download",
      icon: canSaveInPlace ? Save : Download,
      keys: parse("Mod+S"),
      reserve: true,
      aliases: canSaveInPlace ? [] : [saveAsKeys],
      enabled: editable,
      run: canSaveInPlace ? actions.save : actions.saveAs,
    },
    ...(canSaveInPlace ? [saveAs] : []),
    {
      menu: "File",
      group: 2,
      id: "import-pages",
      title: "Import pages from a file…",
      icon: FileInput,
      enabled: editable && !ctx.inserting,
      run: ctx.startInsert,
    },
    {
      menu: "File",
      group: 2,
      id: "export-pages",
      title: "Export a copy…",
      icon: FileOutput,
      enabled: editable,
      run: () => ctx.startExport(doc.selection.length ? "selected" : "all"),
    },
    {
      menu: "File",
      group: 3,
      id: "close",
      title: "Close file",
      icon: X,
      enabled: doc.status !== "empty",
      run: actions.closeTab,
    },
  ];
}
