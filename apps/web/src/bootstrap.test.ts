import { expect, mock, test } from "bun:test";
import type { EngineRequest } from "@pdf-editor/core";
import type { EngineClient } from "@pdf-editor/core/engine-client";
import { startEditor } from "./bootstrap";
import { createWebServices } from "./services";

test("starts one worker before loading the editor and reuses it to open documents", async () => {
  const transport = new EventTarget();
  const postMessage = mock<(message: EngineRequest, transfer: Transferable[]) => void>((message) => {
    if (message.kind !== "call" || message.method !== "open") return;
    queueMicrotask(() =>
      transport.dispatchEvent(
        new MessageEvent("message", {
          data: { requestId: message.requestId, ok: false, error: { code: "damaged", message: "Damaged PDF" } },
        }),
      ),
    );
  });
  const worker = mock(() => Object.assign(transport, { postMessage }));
  const originalWorker = Object.getOwnPropertyDescriptor(globalThis, "Worker")!;
  Object.defineProperty(globalThis, "Worker", { configurable: true, value: worker });
  const wasmUrl = "https://example.test/assets/pdfium.wasm";
  let services: ReturnType<typeof createWebServices> | undefined;
  const mountEditor = (engine: EngineClient) => {
    services = createWebServices(engine);
  };
  try {
    await startEditor(wasmUrl, async () => {
      expect(worker).toHaveBeenCalledTimes(1);
      expect(postMessage.mock.calls).toEqual([
        [{ kind: "call", method: "init", requestId: 1, params: { wasmUrl } }, []],
      ]);
      return { mountEditor };
    });
    const { workspace } = services!;
    await workspace.open({ name: "sample.pdf", bytes: new TextEncoder().encode("%PDF-1.7\n").buffer });
    const methods = postMessage.mock.calls.map(([message]) => message.kind === "call" && message.method);
    expect(methods).toEqual(["init", "open"]);
    expect(worker).toHaveBeenCalledTimes(1);
  } finally {
    Object.defineProperty(globalThis, "Worker", originalWorker);
  }
});
