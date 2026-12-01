import { unionBounds } from "./line-range";
import {
  buildVisualLines,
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
  readonly editing: boolean;
  /** Whether the layer is in Edit text mode; leaving it clears the selection. */
  readonly active: boolean;
}

export interface BlockSelection {
  readonly ids: readonly string[];
  readonly range: {
    readonly id: string;
    readonly bounds: ReturnType<typeof unionBounds>;
    readonly members: readonly [PageTextObject, PageTextObject, ...PageTextObject[]];
  } | null;
  /** @param ids The selected lines. @returns Nothing. */
  select(ids: readonly string[]): void;
}

const EMPTY_IDS: readonly string[] = [];

/** Does nothing; a selected range has no text editor to focus. @returns Nothing. */
const noFocus = (): void => undefined;

/**
 * Keeps an explicit range selected and connects it to the format controls: the format bar and Text section act on
 * all its lines, the Paragraph section aligns and spaces them. Every change is one undo step.
 * @param input The page's text, whether a line is being edited, and whether Edit text is active.
 * @returns The selection and how to change it.
 */
export function useBlockSelection({ pageId, objects, editing, active }: BlockSelectionInput): BlockSelection {
  const { session } = useEditorServices();
  const [ids, setIds] = useState(EMPTY_IDS);
  const [wasActive, setWasActive] = useState(active);
  if (active !== wasActive) {
    setWasActive(active);
    if (!active) setIds(EMPTY_IDS);
  }
  const extras = useRef<{ id: string; before: number; after: number } | null>(null);
  const paragraph = useMemo(() => {
    if (!active || editing || ids.length < 2) return null;
    const byId = new Map(objects.map((object) => [object.id, object]));
    const selected = ids.flatMap((id) => byId.get(id) ?? []);
    const [first, second, ...rest] = selected;
    if (!first || !second) return null;
    const members: [PageTextObject, PageTextObject, ...PageTextObject[]] = [first, second, ...rest];
    return { id: JSON.stringify([pageId, ...[...ids].sort()]), bounds: unionBounds(members), members };
  }, [active, editing, ids, objects, pageId]);
  const members = useMemo(() => paragraph?.members ?? [], [paragraph]);
  const rows = useMemo(() => buildVisualLines(members), [members]);
  const lines = useMemo(() => layoutLines(rows, members), [rows, members]);
  const markerIds = useMemo(() => rows.flatMap(({ marker }) => (marker ? [marker.lineId] : [])), [rows]);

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
      if (useParagraphControls.getState().selected?.owner === pageId) setParagraphControls(null);
    };
  }, [align, applyStyle, lines, markerIds, members, pageId, paragraph, space]);

  const owner = useParagraphControls((state) => state.selected?.owner);
  const [seenOwner, setSeenOwner] = useState(owner);
  if (owner !== seenOwner) {
    // Another page took the selection: this page lets go of its own.
    setSeenOwner(owner);
    if (owner !== undefined && owner !== pageId) setIds(EMPTY_IDS);
  }

  useEffect(() => {
    if (!ids.length) return;
    /** @param event The key pressed. @returns Nothing. */
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) setIds(EMPTY_IDS);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [ids]);

  return { ids: active ? ids : EMPTY_IDS, range: paragraph, select: setIds };
}
