import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { pdfiumWasm } from "../testing/fixtures";
import { loadPdfium } from "./pdfium-loader";

const wasmUrl = "https://example.test/assets/pdfium.wasm";

afterEach(() => mock.restore());

test("gives the response to streaming compilation without buffering it", async () => {
  const response = new Response(pdfiumWasm(), { headers: { "Content-Type": "application/wasm" } });
  const buffered = spyOn(response, "arrayBuffer");
  const streaming = spyOn(WebAssembly, "compileStreaming");
  const fetchWasm = spyOn(globalThis, "fetch").mockResolvedValue(response);

  expect((await loadPdfium(wasmUrl)).PDFiumExt_Init).toBeFunction();
  expect(fetchWasm).toHaveBeenCalledWith(wasmUrl);
  expect(streaming).toHaveBeenCalledWith(response);
  expect(buffered).not.toHaveBeenCalled();
});

test("uses the same response for the buffered fallback when MIME prevents streaming", async () => {
  const response = new Response(pdfiumWasm(), { headers: { "Content-Type": "application/octet-stream" } });
  const buffered = spyOn(response, "arrayBuffer");
  const streaming = spyOn(WebAssembly, "compileStreaming").mockRejectedValue(new TypeError("Incorrect MIME type"));
  const fetchWasm = spyOn(globalThis, "fetch").mockResolvedValue(response);

  expect((await loadPdfium(wasmUrl)).PDFiumExt_Init).toBeFunction();
  expect(streaming).toHaveBeenCalledWith(response);
  expect(buffered).toHaveBeenCalledTimes(1);
  expect(fetchWasm).toHaveBeenCalledTimes(1);
});

test("fetches again when a streaming error leaves the response body consumed", async () => {
  const response = new Response(pdfiumWasm());
  const fallback = new Response(pdfiumWasm());
  const fetchWasm = spyOn(globalThis, "fetch").mockResolvedValueOnce(response).mockResolvedValueOnce(fallback);
  spyOn(WebAssembly, "compileStreaming").mockImplementation(async () => {
    await response.arrayBuffer();
    throw new TypeError("Stream failed");
  });

  expect((await loadPdfium(wasmUrl)).PDFiumExt_Init).toBeFunction();
  expect(fetchWasm).toHaveBeenCalledTimes(2);
});

test("buffers the response when streaming compilation is unavailable", async () => {
  const response = new Response(pdfiumWasm(), { headers: { "Content-Type": "application/wasm" } });
  spyOn(globalThis, "fetch").mockResolvedValue(response);
  const buffered = spyOn(response, "arrayBuffer");
  const compileStreaming = Object.getOwnPropertyDescriptor(WebAssembly, "compileStreaming")!;
  Object.defineProperty(WebAssembly, "compileStreaming", { ...compileStreaming, value: undefined });
  try {
    expect((await loadPdfium(wasmUrl)).PDFiumExt_Init).toBeFunction();
    expect(buffered).toHaveBeenCalledTimes(1);
  } finally {
    Object.defineProperty(WebAssembly, "compileStreaming", compileStreaming);
  }
});

test("reports an HTTP failure before compiling", async () => {
  spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 404 }));
  const streaming = spyOn(WebAssembly, "compileStreaming");

  await expect(loadPdfium(wasmUrl)).rejects.toThrow("(404)");
  expect(streaming).not.toHaveBeenCalled();
});
