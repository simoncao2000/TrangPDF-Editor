import { init, type WrappedPdfiumModule } from "@embedpdf/pdfium";

/**
 * Requests the PDFium binary and reports HTTP errors before passing its body to WebAssembly.
 * @param url PDFium's asset URL.
 * @returns The successful response.
 */
async function fetchWasm(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url} (${response.status}).`);
  return response;
}

/**
 * Compiles PDFium as it downloads, or buffers it when streaming is unavailable or fails.
 * @param source PDFium's asset URL or its already downloaded bytes.
 * @returns The initialized module wrapper.
 */
export async function loadPdfium(source: string | ArrayBuffer): Promise<WrappedPdfiumModule> {
  if (typeof source !== "string") return init({ wasmBinary: source });

  const response = await fetchWasm(source);
  if (typeof WebAssembly.compileStreaming !== "function") {
    return init({ wasmBinary: await response.arrayBuffer() });
  }

  let compiled: WebAssembly.Module;
  try {
    compiled = await WebAssembly.compileStreaming(response);
  } catch (streamError) {
    try {
      // A MIME rejection leaves the body readable. Retry the fetch only if the stream used it.
      const buffered = response.bodyUsed ? await fetchWasm(source) : response;
      return await init({ wasmBinary: await buffered.arrayBuffer() });
    } catch (bufferError) {
      throw new AggregateError([streamError, bufferError], `Could not initialize PDFium: ${String(bufferError)}`);
    }
  }

  return init({
    /**
     * @param imports Imports supplied by PDFium's Emscripten runtime.
     * @param receive Registers the instance with that runtime.
     * @returns The exports of the compiled PDFium instance.
     */
    instantiateWasm(imports, receive) {
      const instance = new WebAssembly.Instance(compiled, imports);
      receive(instance);
      return instance.exports;
    },
  });
}
