import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { warmEditor, warmEditorOnIdle } from "./warm-editor";

type BrowserGlobal = "document" | "window" | "navigator";
const globals = new Map<BrowserGlobal, PropertyDescriptor | undefined>();

/** @param name Browser global to replace. @param value Test double. @returns Nothing. */
function stubBrowserGlobal(name: BrowserGlobal, value: object): void {
  globals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
  Object.defineProperty(globalThis, name, { configurable: true, value });
}

afterEach(() => {
  mock.restore();
  for (const [name, descriptor] of globals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
  globals.clear();
});

test("automatic warm-up waits for load and then schedules an idle callback", () => {
  const addEventListener = mock();
  const requestIdleCallback = mock();
  const querySelector = mock();
  const connection = { effectiveType: "4g" };
  const documentState = { readyState: "loading", querySelector };
  stubBrowserGlobal("navigator", { connection });
  stubBrowserGlobal("document", documentState);
  stubBrowserGlobal("window", { addEventListener, requestIdleCallback });

  warmEditorOnIdle();
  expect(addEventListener).toHaveBeenCalledWith("load", warmEditorOnIdle, { once: true });
  expect(requestIdleCallback).not.toHaveBeenCalled();

  documentState.readyState = "complete";
  addEventListener.mock.calls[0][1]();
  expect(requestIdleCallback).toHaveBeenCalledTimes(1);
  connection.effectiveType = "3g";
  requestIdleCallback.mock.calls[0][0]();
  expect(querySelector).not.toHaveBeenCalled();
  connection.effectiveType = "4g";
  requestIdleCallback.mock.calls[0][0]();
  expect(querySelector).toHaveBeenCalledWith("meta[data-editor-wasm]");
});

test("automatic warm-up falls back to a delayed task when idle callbacks are unavailable", () => {
  const setTimeout = mock();
  stubBrowserGlobal("document", { readyState: "complete" });
  stubBrowserGlobal("window", { setTimeout });

  warmEditorOnIdle();
  expect(setTimeout).toHaveBeenCalledWith(expect.any(Function), 250);
});

test.each([
  { saveData: true, effectiveType: "4g" },
  ...["slow-2g", "2g", "3g"].map((effectiveType) => ({
    effectiveType,
  })),
])("skips speculative requests on a restricted connection (%o)", (connection) => {
  const requestIdleCallback = mock();
  stubBrowserGlobal("navigator", { connection });
  stubBrowserGlobal("document", { readyState: "complete" });
  stubBrowserGlobal("window", { requestIdleCallback });

  warmEditorOnIdle();

  expect(requestIdleCallback).not.toHaveBeenCalled();
});

/** @returns Nothing. Installs a document double that serves editor asset metadata and records preload links. */
function stubEditorDocument(): ReturnType<typeof mock> {
  const append = mock();
  stubBrowserGlobal("document", {
    querySelector: () => ({ content: "/assets/editor.js", dataset: { editorWasm: "/assets/pdfium.wasm" } }),
    createElement: () => ({}),
    head: { append },
  });
  return append;
}

test("idle warm-up preloads the editor module and never fetches PDFium", () => {
  const fetchAsset = spyOn(globalThis, "fetch").mockResolvedValue(new Response());
  const append = stubEditorDocument();
  stubBrowserGlobal("navigator", { connection: { effectiveType: "4g" } });
  stubBrowserGlobal("window", { requestIdleCallback: (callback: () => void) => callback() });
  Object.assign(document, { readyState: "complete" });

  warmEditorOnIdle();

  expect(append).toHaveBeenCalledWith({ rel: "modulepreload", href: "/assets/editor.js", crossOrigin: "anonymous" });
  expect(fetchAsset).not.toHaveBeenCalled();
});

test("user intent fetches PDFium once even with data saving and a slow connection", () => {
  const fetchAsset = spyOn(globalThis, "fetch").mockResolvedValue(new Response());
  stubBrowserGlobal("navigator", { connection: { saveData: true, effectiveType: "2g" } });
  stubEditorDocument();

  warmEditor();
  warmEditor();

  expect(fetchAsset).toHaveBeenCalledTimes(1);
  expect(fetchAsset).toHaveBeenCalledWith("/assets/pdfium.wasm", { priority: "low" });
});
