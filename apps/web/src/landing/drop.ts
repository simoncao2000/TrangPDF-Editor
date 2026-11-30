import { handoff } from "./handoff";
import { validateFile } from "./validate";
import { warmEditor } from "./warm-editor";

/** @param open Opens the first dropped file. @returns A function that clears drag feedback. */
function startFileDrop(open: (file?: File) => Promise<void>): () => void {
  const outer = document.querySelector<HTMLElement>(".shot-entrance")!;
  let depth = 0;

  /** @returns Nothing. Clears drag feedback, including after returning with Back. */
  function clearDrag() {
    depth = 0;
    document.body.classList.remove("dragging");
    outer.classList.remove("floating");
  }

  document.addEventListener("dragenter", (event) => {
    if (!event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    warmEditor();
    if (!depth++) {
      const rect = outer.getBoundingClientRect();
      outer.classList.toggle("floating", rect.bottom < 80 || rect.top > innerHeight);
      document.body.classList.add("dragging");
    }
  });
  document.addEventListener("dragover", (event) => {
    if (event.dataTransfer?.types.includes("Files")) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    }
  });
  document.addEventListener("dragleave", () => {
    if (depth && !--depth) clearDrag();
  });
  document.addEventListener("drop", (event) => {
    if (!event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    clearDrag();
    void open(event.dataTransfer.files[0]);
  });
  return clearDrag;
}

/** @param input The shared picker. @returns Nothing. Wires up the landing's open buttons. */
function bindOpenButtons(input: HTMLInputElement): void {
  for (const button of document.querySelectorAll("[data-open]")) {
    button.addEventListener("pointerenter", warmEditor);
    button.addEventListener("focus", warmEditor);
    button.addEventListener("touchstart", warmEditor, { passive: true });
    button.addEventListener("click", () => input.click());
  }
}

/** @returns Nothing. Installs the shared picker and document-wide file drop surface. */
export function startDrop() {
  const input = document.querySelector<HTMLInputElement>("#file")!;
  const error = document.querySelector<HTMLElement>("#error")!;
  let busy = false;

  /** @param file First dropped or selected file. @returns When navigation starts or validation finishes. */
  async function open(file?: File) {
    if (!file || busy) return;
    busy = true;
    error.textContent = "";
    let ticket: string | undefined;
    let navigating = false;
    try {
      const message = await validateFile(file);
      if (message) {
        error.textContent = message;
        return;
      }
      const id = crypto.randomUUID();
      await handoff(id, file);
      ticket = id;
      location.assign(`/app?open=${encodeURIComponent(ticket)}`);
      navigating = true;
    } catch {
      if (ticket) void handoff(ticket).catch(() => undefined);
      error.textContent = "Couldn't hand the file to the editor here. Opening the editor — pick the file again there.";
      location.assign("/app?pick=again");
      navigating = true;
    } finally {
      if (!navigating) busy = false;
      input.value = "";
    }
  }

  bindOpenButtons(input);
  const clearDrag = startFileDrop(open);
  input.addEventListener("change", () => void open(input.files?.[0]));
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    clearDrag();
    busy = false;
  });
}
