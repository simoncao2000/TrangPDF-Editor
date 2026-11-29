import { createContext, createElement, useContext, useMemo, type ReactNode } from "react";
import { useDocument, useEditorServices } from "../editor/hooks";
import { useDocumentActions } from "../editor/use-document-actions";
import { useExport } from "../editor/use-export";
import { useFileOpener } from "../editor/use-file-opener";
import { useInsertPending, useStartInsertPages } from "../editor/use-insert-pages";
import { useViewMode } from "../routing/hooks";
import { useAnnotationUi } from "../state/annotation-store";
import { useLayout } from "../state/layout-store";
import { useShowPalette } from "../state/palette-store";
import { useTheme } from "../state/theme-store";
import { useViewer } from "../state/viewer-store";
import { buildContext } from "./context";
import { registry } from "./registry";
import type { Action } from "./action";

const Actions = createContext<readonly Action[]>([]);

/**
 * @param props Editor surfaces sharing one registry.
 * @returns The registry provider.
 */
export function ActionProvider({ children }: { children: ReactNode }) {
  const { files, session } = useEditorServices();
  const doc = useDocument((state) => state);
  const actions = useDocumentActions();
  const { openFromPicker: openFile } = useFileOpener();
  const startInsert = useStartInsertPages();
  const inserting = useInsertPending();
  const startExport = useExport((state) => state.open);
  const { mode, setMode } = useViewMode();
  const viewer = useViewer();
  const layout = useLayout();
  const setTool = useAnnotationUi((state) => state.setTool);
  const setTheme = useTheme((state) => state.setPreference);
  const showPalette = useShowPalette();
  const list = useMemo(
    () =>
      registry(
        buildContext({
          doc,
          actions,
          openFile,
          startInsert,
          inserting,
          startExport,
          mode,
          setMode,
          viewer,
          layout,
          setTool,
          setTheme,
          showPalette,
          canSaveInPlace: files.canSaveInPlace,
          select: (ids) => session.select(ids),
        }),
      ),
    [
      doc,
      actions,
      openFile,
      startInsert,
      inserting,
      startExport,
      mode,
      setMode,
      viewer,
      layout,
      setTool,
      setTheme,
      showPalette,
      files,
      session,
    ],
  );
  return createElement(Actions.Provider, { value: list }, children);
}

/** @returns The shared action list for this editor. */
export function useActions() {
  return useContext(Actions);
}
