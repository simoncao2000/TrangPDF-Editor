import { EngineClient, spawnEngineWorker } from "@pdf-editor/core/engine-client";

interface EditorEntry {
  mountEditor(engine: EngineClient): void;
}

/**
 * Starts PDFium on its own worker before requesting the editor entry.
 * @param wasmUrl PDFium's absolute asset URL.
 * @param loadEditor Loads the editor module.
 * @returns When the editor has mounted.
 */
export async function startEditor(wasmUrl: string, loadEditor: () => Promise<EditorEntry>): Promise<void> {
  const engine = new EngineClient(spawnEngineWorker());
  const initializing = engine.call("init", { wasmUrl });
  // A later file-open call reports the initialization failure through the editor's error dialog.
  void initializing.promise.catch(() => undefined);
  const { mountEditor } = await loadEditor();
  mountEditor(engine);
}
