import {
  composeCommands,
  detectAlignment,
  detectSpacing,
  formatPageTextGroup,
  layoutLines,
  movePageTextLines,
  planAlignment,
  planGroupEdits,
  planSizeGuard,
  planSpacing,
  type PageTextObject,
  type PageTextParagraph,
  type ParagraphAlign,
  type SpacingState,
} from "@pdf-editor/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEditorServices } from "../../editor/hooks";
import { setParagraphControls, useParagraphControls } from "../../state/paragraph-store";
import { useToast } from "../../state/toast-store";
import { registerEditFonts } from "../text-format/register-edit-fonts";
import type { RunStyle } from "../text-format/text-runs";
import { clearStyleDraft, setStyleDraft } from "../text-format/use-text-style";
import { runChangeOf, sharedBlockStyle } from "./block-style";

/** Extra spacing differing by less than this many points counts as the value the user set. */
const EXTRA_TOLERANCE = 0.5;

interface BlockSelectionInput {
  readonly pageId: string;
  readonly objects: readonly PageTextObject[];
  readonly paragraphs: readonly PageTextParagraph[];
  /** Whether the layer is in Edit text mode; leaving it clears the selection. */
  readonly active: boolean;
}

export interface BlockSelection {
  /** The selected paragraph's id. */
  readonly selectedId: string | null;
  /** Selects a paragraph, or clears the selection with null. */
  select(id: string | null): void;
}

/** Does nothing; a selected paragraph has no text editor to focus. @returns Nothing. */
const noFocus = (): void => undefined;

/**
 * Keeps one paragraph selected and connects it to the format controls: the format bar and Text section act on
 * all its lines, the Paragraph section aligns and spaces them. Every change is one undo step.
 * @param input The page's text, its paragraphs and whether Edit text is active.
 * @returns The selection and how to change it.
 */
export function useBlockSelection({ pageId, objects, paragraphs, active }: BlockSelectionInput): BlockSelection {
  const { session } = useEditorServices();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const extras = useRef<{ id: string; before: number; after: number } | null>(null);
  const paragraph = active ? (paragraphs.find(({ id }) => id === selectedId) ?? null) : null;
  const members = useMemo(
    () => (paragraph ? objects.filter((object) => paragraph.lineIds.includes(object.id)) : []),
    [objects, paragraph],
  );
  const lines = useMemo(() => (paragraph ? layoutLines(paragraph, objects) : []), [objects, paragraph]);
  const markerIds = useMemo(
    () => paragraph?.lines.flatMap((line) => (line.marker ? [line.marker.lineId] : [])) ?? [],
    [paragraph],
  );

  /** @param message What went wrong. @param error The failure. @returns Nothing. */
  const fail = useCallback((message: string, error: unknown) => {
    useToast.getState().show(`${message}${error instanceof Error ? `: ${error.message}` : ""}`, { tone: "error" });
  }, []);

  const applyStyle = useCallback(
    (patch: Partial<RunStyle>) => {
      if (!paragraph) return;
      const change = runChangeOf(patch, sharedBlockStyle(members, markerIds), markerIds);
      const edits = planGroupEdits(members, change);
      if (!edits.length) return;
      const size = patch.fontSize;
      const guard =
        size === undefined
          ? { moves: [], overflow: false }
          : planSizeGuard(
              lines,
              lines.map((line) => size / line.fontSize),
              paragraph.bounds.x + paragraph.bounds.width,
            );
      const run = async () => {
        if (patch.fontFamily || patch.fontChoice)
          await registerEditFonts(
            session,
            pageId,
            edits.flatMap(({ runs }) => runs),
          );
        session.dispatch((content) =>
          composeCommands("Format paragraph", [
            ...(guard.moves.length ? [movePageTextLines(content, pageId, guard.moves)] : []),
            formatPageTextGroup(content, pageId, members, change),
          ]),
        );
        if (guard.overflow) useToast.getState().show("Some lines run past the paragraph edge");
      };
      run().catch((error: unknown) => fail("Could not format the paragraph", error));
    },
    [fail, lines, markerIds, members, pageId, paragraph, session],
  );

  const align = useCallback(
    (alignment: ParagraphAlign) => {
      const moves = planAlignment(lines, alignment);
      if (moves.length) session.dispatch((content) => movePageTextLines(content, pageId, moves));
    },
    [lines, pageId, session],
  );

  const space = useCallback(
    (target: SpacingState) => {
      if (!paragraph) return;
      extras.current = { id: paragraph.id, before: target.before, after: target.after };
      const moves = planSpacing(lines, target, detectSpacing(lines));
      if (moves.length) session.dispatch((content) => movePageTextLines(content, pageId, moves));
    },
    [lines, pageId, paragraph, session],
  );

  useEffect(() => {
    if (!paragraph) return;
    const text = members.map((object) => object.text).join(" ");
    setStyleDraft({
      pageId,
      pageText: true,
      text,
      blockText: text,
      style: sharedBlockStyle(members, markerIds),
      apply: applyStyle,
      focus: noFocus,
    });
    const detected = detectSpacing(lines);
    const kept = extras.current;
    const remembered =
      kept?.id === paragraph.id &&
      Math.abs(kept.before + kept.after - detected.before - detected.after) < EXTRA_TOLERANCE;
    setParagraphControls({
      owner: pageId,
      alignment: detectAlignment(lines),
      spacing: remembered ? { ...detected, before: kept.before, after: kept.after } : detected,
      align,
      space,
    });
    return () => {
      clearStyleDraft(applyStyle);
      setParagraphControls(null);
    };
  }, [align, applyStyle, lines, markerIds, members, pageId, paragraph, space]);

  const owner = useParagraphControls((state) => state.selected?.owner);
  const [seenOwner, setSeenOwner] = useState(owner);
  if (owner !== seenOwner) {
    // Another page took the selection: this page lets go of its own.
    setSeenOwner(owner);
    if (owner !== undefined && owner !== pageId) setSelectedId(null);
  }

  useEffect(() => {
    if (!paragraph) return;
    /** @param event The key pressed. @returns Nothing. */
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) setSelectedId(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [paragraph]);

  return { selectedId: paragraph?.id ?? null, select: setSelectedId };
}
