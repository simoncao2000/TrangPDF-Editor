import { MAX_FILE_BYTES } from "@pdf-editor/shared";
import { inspectPdfBytes } from "../../../../packages/core/src/validate";

/** @param file Local selection. @returns A readable error message, or an empty string for an accepted PDF. */
export async function validateFile(file: Blob): Promise<string> {
  if (file.size > MAX_FILE_BYTES) return "This file is too large. Choose a PDF up to 500 MB.";
  const header = await file.slice(0, 1024).arrayBuffer();
  return inspectPdfBytes(header) ? "This file is not a PDF. Choose a PDF to open." : "";
}
