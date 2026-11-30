let warmed = false;

/** @returns Nothing. Starts the build's editor module and WASM requests once. */
export function warmEditor(): void {
  if (warmed) return;
  const assets = document.querySelector<HTMLMetaElement>("meta[data-editor-wasm]");
  if (!assets?.content || !assets.dataset.editorWasm) return;
  warmed = true;

  const editor = document.createElement("link");
  editor.rel = "modulepreload";
  editor.href = assets.content;
  editor.crossOrigin = "anonymous";

  document.head.append(editor);

  // Consume the response so the editor worker can reuse the cached bytes across navigation.
  void fetch(assets.dataset.editorWasm, { priority: "low" })
    .then((response) => response.arrayBuffer())
    .catch(() => undefined);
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

/** @returns Nothing. Starts speculative requests if the connection still permits them. */
function warmEditorIfAllowed(): void {
  if (allowsIdleWarmup()) warmEditor();
}

/** @returns Nothing. Schedules speculative requests after the landing loads. */
export function warmEditorOnIdle(): void {
  if (!allowsIdleWarmup()) return;
  if (document.readyState !== "complete") {
    window.addEventListener("load", warmEditorOnIdle, { once: true });
    return;
  }
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(warmEditorIfAllowed);
  else window.setTimeout(warmEditorIfAllowed, 250);
}
