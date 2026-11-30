import wasmUrl from "@embedpdf/pdfium/pdfium.wasm?url";
import { startEditor } from "./bootstrap";

void startEditor(new URL(wasmUrl, location.href).href, () => import("./editor-entry"));
