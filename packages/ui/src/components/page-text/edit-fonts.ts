import type { DocumentSession, TextRun } from "@pdf-editor/core";
import { useEffect, useState } from "react";
import { useToast } from "../../state/toast-store";
import {
  activateDocumentFont,
  bundledFontBytes,
  documentChoiceId,
  loadBundledFont,
  pageFontChoice,
  releaseDocumentFonts,
} from "../text-format/font-model";
import { getNextTextStyle, refreshTextStyle } from "../text-format/use-text-style";

/**
 * Registers the fonts needed by changed runs before the edit goes to the worker.
 * @param session The active editing session.
 * @param pageId The destination page.
 * @param runs The changed runs.
 * @returns When their available font bytes have been registered.
 */
export async function registerEditFonts(
  session: DocumentSession,
  pageId: string,
  runs: readonly TextRun[],
): Promise<void> {
  const results = await Promise.allSettled(
    runs.map(async (run) => {
      const { font, fontFamily, italic } = run;
      const id = font?.kind === "embedded" ? font.fontId : "";
      const bytes = bundledFontBytes(id);
      if (bytes) {
        await session.registerTextFont(pageId, id, bytes);
        return;
      }
      if (id && !id.startsWith("document:") && !id.startsWith("bundled:")) return;
      if (!id.startsWith("bundled:")) {
        const { needsFallback } = await session.checkPageTextFont(pageId, run, true);
        if (!needsFallback) return;
      }
      const family = font?.kind === "standard" ? font.family : fontFamily;
      const bundled = id.startsWith("bundled:")
        ? id.split(":")[1]!
        : family === "Times"
          ? "lora"
          : family === "Courier"
            ? "jet-brains-mono"
            : "inter";
      const fallback = await loadBundledFont(bundled, italic);
      await session.registerTextFont(pageId, fallback.fontId, fallback.bytes);
    }),
  );
  if (results.some(({ status }) => status === "rejected")) {
    useToast.getState().show("Some fonts could not be loaded.", { tone: "error" });
  }
}

/**
 * Loads only document faces that the existing line uses.
 * @param session The editing session.
 * @param pageId The edited page.
 * @param source The original runs.
 * @returns Whether the page faces have finished loading.
 */
export function useSourceFaces(session: DocumentSession, pageId: string, source: readonly TextRun[]): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const activation = { session, pageId, signal: controller.signal };
    const ids = new Set(source.flatMap(({ font }) => (font?.kind === "embedded" ? [font.documentFontId] : [])));
    if (ids.size) {
      void session
        .readPageFonts(pageId)
        .then(async (fonts) => {
          if (controller.signal.aborted) return;
          await Promise.allSettled(
            fonts
              .filter(({ id }) => ids.has(id))
              .map((font) => {
                const choice = pageFontChoice(documentChoiceId(session, pageId, font.id), font);
                return activateDocumentFont(choice, activation).catch(() =>
                  activateDocumentFont({ ...choice, document: { ...font, bytes: undefined } }, activation),
                );
              }),
          );
          if (!controller.signal.aborted) {
            refreshTextStyle();
            setReady(true);
          }
        })
        .catch(() => undefined);
    }
    return () => {
      controller.abort();
      releaseDocumentFonts(pageId, session, getNextTextStyle().fontChoice);
    };
  }, [pageId, session, source]);
  return ready;
}
