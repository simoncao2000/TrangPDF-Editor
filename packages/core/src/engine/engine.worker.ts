/// <reference lib="webworker" />
/**
 * Worker entry point. Started by `spawnEngineWorker()`; everything else lives in `engine-host.ts`.
 */
import { createEngineHost } from "./engine-host";
import { PdfiumEngine } from "./pdfium-engine";
import type { EngineRequest } from "./protocol";

const scope = self as unknown as DedicatedWorkerGlobalScope;

const host = createEngineHost({
  createEngine: PdfiumEngine.create,
  toBitmap: ({ width, height, pixels }) => createImageBitmap(new ImageData(pixels, width, height)),
  post: (response, transfer = []) => scope.postMessage(response, transfer),
});

scope.addEventListener("message", (event: MessageEvent<EngineRequest>) => host.receive(event.data));
