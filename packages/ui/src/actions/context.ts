import type { DocumentState } from "@pdf-editor/core";
import type { DocumentActions } from "../editor/use-document-actions";
import type { ExportScope } from "../editor/use-export";
import type { ViewerMode } from "../routing/search";
import type { Tool } from "../state/annotation-store";
import type { LayoutState } from "../state/layout-store";
import type { ThemePreference } from "../state/theme-store";
import type { ViewerState } from "../state/viewer-store";

interface Inputs {
  doc: Pick<DocumentState, "status" | "pages" | "selection" | "undoLabel" | "redoLabel">;
  actions: Pick<DocumentActions, "save" | "saveAs" | "undo" | "redo" | "rotate" | "remove" | "closeTab">;
  layout: Omit<LayoutState, "moveTools">;
  viewer: Pick<ViewerState, "currentPage" | "goToPage" | "setZoomMode" | "zoomBy">;
  mode: ViewerMode;
  canSaveInPlace: boolean;
  inserting: boolean;
  setMode(mode: ViewerMode): void;
  select(ids: readonly string[]): void;
  openFile(): void;
  startInsert(): void;
  startExport(scope: ExportScope): void;
  setTool(tool: Tool): void;
  setTheme(preference: ThemePreference): void;
  showPalette(query?: string): void;
}

/** Inputs and derived document state available to every area. */
export type ActionContext = ReturnType<typeof buildContext>;

/**
 * @param inputs Current state and editor services.
 * @returns A snapshot with the active page selection.
 */
export function buildContext(inputs: Inputs) {
  const { status, pages, selection } = inputs.doc;
  const page = pages[inputs.viewer.currentPage];
  return {
    ...inputs,
    editable: status === "clean" || status === "dirty",
    target: selection.length ? selection : page ? [page.id] : [],
  };
}
