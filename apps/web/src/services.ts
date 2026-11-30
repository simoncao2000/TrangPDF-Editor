/**
 * Builds the editor services for the web: the browser file adapter, the engine worker, the
 * workspace of open documents and the page renderer. The only place that knows the app runs in a
 * browser.
 */
import { createDocumentSession, createWorkspace, type EngineClient, PageRenderer } from "@pdf-editor/core";
import { createWebFileAdapter, createWebFontFileStore } from "@pdf-editor/platform";
import type { EditorServices } from "@pdf-editor/ui";

/**
 * @param engine The engine already started by the bootstrap.
 * @returns Services for <EditorProvider>. Engine calls wait in the worker queue until initialization ends.
 */
export function createWebServices(engine: EngineClient): EditorServices {
  return {
    files: createWebFileAdapter(),
    fontFiles: createWebFontFileStore(),
    workspace: createWorkspace(() => createDocumentSession(engine)),
    renderer: new PageRenderer(engine),
  };
}
