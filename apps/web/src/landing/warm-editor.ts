let moduleWarmed = false;
let wasmWarmed = false;

/** @returns The build's asset metadata element, when it carries both URLs. */
function editorAssets(): HTMLMetaElement | undefined {
  const assets = document.querySelector<HTMLMetaElement>("meta[data-editor-wasm]");
  return assets?.content && assets.dataset.editorWasm ? assets : undefined;
}

/** @returns Nothing. Adds a module preload for the editor entry once. */
function preloadEditorModule(): void {
  if (moduleWarmed) return;
  const assets = editorAssets();
  if (!assets) return;
  moduleWarmed = true;

  const editor = document.createElement("link");
  editor.rel = "modulepreload";
  editor.href = assets.content;
  editor.crossOrigin = "anonymous";
  document.head.append(editor);
}

/** @returns Nothing. Fetches PDFium at low priority once so the HTTP cache keeps it for the editor. */
function fetchEditorWasm(): void {
  if (wasmWarmed) return;
  const assets = editorAssets();
  if (!assets) return;
  wasmWarmed = true;

  // Consume the response so the editor worker can reuse the cached bytes across navigation.
  void fetch(assets.dataset.editorWasm!, { priority: "low" })
    .then((response) => response.arrayBuffer())
    .catch(() => undefined);
}

/** @returns Nothing. Warms the editor module and PDFium once, on explicit intent to open a PDF. */
export function warmEditor(): void {
  preloadEditorModule();
  fetchEditorWasm();
}

interface NetworkInformation {
  readonly saveData?: boolean;
  readonly effectiveType?: string;
}

/** @returns Whether the browser allows speculative editor downloads on the current connection. */
function allowsIdleWarmup(): boolean {
  const { connection } = navigator as Navigator & { connection?: NetworkInformation };
  return !connection?.saveData && !["slow-2g", "2g", "3g"].includes(connection?.effectiveType ?? "");
}

/** @returns Nothing. Preloads the editor module if the connection still permits speculative requests. */
function warmEditorIfAllowed(): void {
  if (allowsIdleWarmup()) preloadEditorModule();
}

/** @returns Nothing. Schedules the editor module preload after the landing loads. */
export function warmEditorOnIdle(): void {
  if (!allowsIdleWarmup()) return;
  if (document.readyState !== "complete") {
    window.addEventListener("load", warmEditorOnIdle, { once: true });
    return;
  }
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(warmEditorIfAllowed);
  else window.setTimeout(warmEditorIfAllowed, 250);
}
