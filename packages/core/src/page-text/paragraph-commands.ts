/** The command that rewrites a whole paragraph as one wrapped text. */
import type { Command } from "../document/commands";
import type { DocumentContent } from "../document/document-state";
import { pageEditCommand } from "../document/page-edit-command";
import type { PageTextObject, TextRun } from "./page-text";
import type { ParagraphLayout } from "./paragraph-layout";

/** What the paragraph says now and where it goes. */
export interface ParagraphEdit extends ParagraphLayout {
  /** The new text as one flow; empty (or blank) deletes the paragraph. */
  readonly runs: readonly TextRun[];
}

/**
 * Replaces a paragraph in a single history step: its lines are switched off and the new lines, wrapped to
 * the paragraph's width with the real font metrics, are added. Undo switches the original lines back on.
 * @param content The current content.
 * @param pageId The page.
 * @param lines The paragraph's original lines.
 * @param edit The new text and the geometry to write it with.
 * @returns The command.
 */
export function editPageParagraph(
  content: DocumentContent,
  pageId: string,
  lines: readonly PageTextObject[],
  edit: ParagraphEdit,
): Command {
  const originals = lines.map(({ id }) => id);
  const runs = edit.runs.filter(({ text }) => text);
  const empty = !runs.some(({ text }) => text.trim());
  const { firstLeft, restLeft, right, baseline, pitch } = edit;
  const layout = { firstLeft, restLeft, right, baseline, pitch };
  let added: Promise<readonly string[]> | undefined;
  const command = pageEditCommand(content, pageId, empty ? "Delete text" : "Edit text", {
    apply: async (engine, at) => {
      if (!added) {
        added = empty
          ? engine("showPageText", { ...at, show: [], hide: originals }).then(() => [])
          : engine("addPageParagraph", { ...at, runs, layout, idBase: crypto.randomUUID(), hide: originals });
        return added;
      }
      return engine("showPageText", { ...at, show: await added, hide: originals });
    },
    undo: async (engine, at) => {
      let ids: readonly string[] = [];
      try {
        ids = (await added) ?? [];
      } catch {
        return;
      }
      return engine("showPageText", { ...at, show: originals, hide: ids });
    },
  });
  return { ...command, discardOnApplyFailure: true };
}
