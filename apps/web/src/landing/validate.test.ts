/// <reference types="bun" />

import { expect, test } from "bun:test";
import { MAX_FILE_BYTES } from "@pdf-editor/shared";
import { validateFile } from "./validate";

test("checks the PDF header regardless of the name or claimed MIME type", async () => {
  expect(await validateFile(new File(["%PDF-1.7"], "document"))).toBe("");
  expect(await validateFile(new Blob(["prefix\n%PDF-1.6"]))).toBe("");
  expect(await validateFile(new File(["plain text"], "fake.pdf", { type: "application/pdf" }))).toContain("not a PDF");
  expect(await validateFile(new Blob([]))).toContain("not a PDF");
});

test("checks the size before reading even the header", async () => {
  const file = new Blob(["%PDF-1.4"]);
  Object.defineProperty(file, "size", { value: MAX_FILE_BYTES, configurable: true });
  expect(await validateFile(file)).toBe("");
  Object.defineProperty(file, "size", { value: MAX_FILE_BYTES + 1 });
  expect(await validateFile(file)).toContain("500 MB");
});
