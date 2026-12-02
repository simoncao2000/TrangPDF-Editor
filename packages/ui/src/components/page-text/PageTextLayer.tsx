import { SnapGuides } from "../text-format/SnapGuides";
import { TEXT_BASELINE_ATTRIBUTE, TEXT_LINE_ATTRIBUTE } from "../text-format/FrameEdges";
import { isEditClick, openTextHit, pageHit } from "./page-hit";
import { commitPageDraft } from "./draft-commands";
import { shouldZoomTap } from "../viewer/use-pinch-zoom";
import {
  annotationRevisionOf,
  composeCommands,
  movePageText,
  pageFrame,
  screenDeltaToPdf,
  screenToPdf,
  type DocumentState,
  type PageTextObject,
  type ScreenPoint,
  type TextRun,
} from "@pdf-editor/core";
import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { useEditorServices } from "../../editor/hooks";
import { useMediaQuery } from "../../hooks/use-media-query";
import { useTextSelection, type PageTextSelection } from "../../state/text-selection-store";
import { useAnnotationUi } from "../../state/annotation-store";
import { usePageTextObjects } from "../annotations/use-page-annotations";
import type { PageDrawInfo } from "../viewer/use-page-geometry";
import { BlockControls } from "./BlockControls";
import { TOUCH_POINTER_QUERY } from "./focus-zoom";
import { DraggedText } from "./DraggedText";
import { PageTextEditor } from "./PageTextEditor";
import { PhoneBlockControls } from "./PhoneBlockControls";
import { showPhoneParagraphStrip } from "../text-format/phone-format-dock";
import { ParagraphFrame } from "./ParagraphFrame";
import { SelectedText } from "./SelectedText";
import { useBlockSelection } from "./use-block-selection";
import { readingOrder, selectionLineIds, spanIds, toggleId, unionBounds } from "./line-range";
import { useLineRangeGesture } from "./use-line-range-gesture";
import { useSelectText } from "./use-select-text";
import { screenBoxOf, useTextDrag } from "./use-text-drag";

const NewTextEditor = lazy(async () => ({ default: (await import("../annotations/NewTextEditor")).NewTextEditor }));

interface PageTextLayerProps {
  readonly onEmptyDoubleTap?: (point: ScreenPoint) => void;
  readonly page: PageDrawInfo;
  readonly zoom: number;
  /** The page's on-screen size in CSS pixels. */
  readonly width: number;
  readonly height: number;
}

/** Arrow keys move text this far, in screen pixels (Shift: ten times). */
const NUDGE = 1;
const NUDGE_FAR = 10;
const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/**
 * The page's own text, made editable. With Select, click a line to edit it. With Edit text,
 * each line is outlined. Select lines to format or drag them to move.
 * Sits under the annotation layer, which only catches presses on annotations.
 * @param props The page, the zoom and the page's on-screen size.
 * @returns An SVG the size of the page, plus the editor or drag preview when active.
 */
export function PageTextLayer({ page, zoom, width, height, onEmptyDoubleTap }: PageTextLayerProps) {
  const { session } = useEditorServices();
  const tool = useAnnotationUi((state) => state.tool);
  const coarse = useMediaQuery(TOUCH_POINTER_QUERY);
  const frame = useMemo(
    () => pageFrame(page.sourceGeometry, page.rotation, zoom),
    [page.sourceGeometry, page.rotation, zoom],
  );
  const active = tool === "editText";
  const selection = useTextSelection((state) => {
    const current = state.selection;
    return tool === "select" && current?.pageId === page.id && current.settled ? current : null;
  });
  const [formatSelection, setFormatSelection] = useState<{
    selection: PageTextSelection;
    ids: readonly string[];
    session: typeof session;
  } | null>(null);
  const formatting =
    !!formatSelection && formatSelection.selection === selection && formatSelection.session === session;
  const objects = usePageTextObjects(page.id, page.revision, active || selection !== null);
  const ordered = useMemo(() => (active ? readingOrder(objects, frame) : []), [active, objects, frame]);
  const lineIds = useMemo(
    () => (selection && !formatting ? selectionLineIds(objects, selection.rects, frame) : []),
    [selection, formatting, objects, frame],
  );
  const selectionBounds = useMemo(() => {
    if (!selection || formatting) return undefined;
    const lines = lineIds.length
      ? objects.filter(({ id }) => lineIds.includes(id))
      : selection.rects.map((bounds) => ({ bounds }));
    const [first, ...rest] = lines;
    return first ? unionBounds([first, ...rest]) : undefined;
  }, [formatting, lineIds, objects, selection]);
  const [editing, setEditing] = useState<PageTextObject | null>(null);
  const [editPoint, setEditPoint] = useState<ScreenPoint | undefined>();

  const blocks = useBlockSelection({
    pageId: page.id,
    objects,
    editing: editing !== null,
    active: active || formatting,
  });
  if (formatSelection && !formatting) {
    setFormatSelection(null);
    blocks.select([]);
  }
  const svg = useRef<SVGSVGElement>(null);
  const gesture = useLineRangeGesture(svg, ordered, blocks.select, active);
  const range = gesture.preview === null ? blocks.range : null;
  const selectedBlock = range?.id ?? null;
  const selected = new Set(gesture.preview ?? blocks.ids);
  const keyboardSpan = useRef<{ anchor: string; end: string } | null>(null);
  const focusRange = useRef(false);
  const showPhoneBlock = showPhoneParagraphStrip(coarse, selectedBlock);
  const editingRef = useRef(editing);
  useEffect(() => {
    editingRef.current = editing;
  }, [editing]);

  /**
   * Opens a line's editor; asking again for the line already open changes nothing, so it never remounts.
   * @param object The line.
   * @param point Where the caret goes, in client coordinates.
   * @returns Nothing.
   */
  const openLine = (object: PageTextObject, point?: ScreenPoint) => {
    if (editingRef.current?.id === object.id) return;
    blocks.select([]);
    setEditPoint(point);
    setEditing(object);
  };

  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const pendingCommit = useRef<Promise<void> | undefined>(undefined);
  const request = useRef(0);
  /**
   * @param lines The lines to move together.
   * @param dx The horizontal PDF displacement.
   * @param dy The vertical PDF displacement.
   * @returns Nothing.
   */
  const move = (lines: readonly PageTextObject[], dx: number, dy: number) =>
    session.dispatch((content) =>
      composeCommands(
        "Move text",
        lines.map((line) => movePageText(content, page.id, line, { dx, dy })),
      ),
    );
  const drag = useTextDrag(frame, move, objects);
  const selectText = useSelectText(page.id, frame, tool === "select");

  /** @returns Nothing. */
  const clearSelection = () => useTextSelection.getState().select(null);

  /** @returns Nothing. */
  const openFormat = () => {
    if (!selection || !lineIds.length) return;
    setFormatSelection({ selection, ids: lineIds, session });
    blocks.select(lineIds, 1);
  };

  useLayoutEffect(() => {
    const id = page.id;
    /** @returns Nothing. */
    return () => {
      const state = useTextSelection.getState();
      if (state.selection?.pageId === id) state.select(null);
    };
  }, [page.id, session]);

  useLayoutEffect(() => {
    if (!selection) return;
    /**
     * @param state The new document snapshot.
     * @param previous The document before the change.
     * @returns Nothing.
     */
    function onDocumentChange(state: DocumentState, previous: DocumentState) {
      if (useTextSelection.getState().selection !== selection) return;
      const after = state.pages.find(({ id }) => id === page.id);
      const revisionChanged = annotationRevisionOf(previous, page.id) !== annotationRevisionOf(state, page.id);
      const undo =
        state.redoLabel !== null &&
        (state.pages !== previous.pages || state.annotationRevisions !== previous.annotationRevisions);
      if (!after || undo) {
        clearSelection();
        return;
      }
      // Paragraph commands keep the selected IDs live while the text objects reload.
      if (!revisionChanged) return;
      if (!formatting || (state.undoLabel !== "Arrange paragraph" && state.undoLabel !== "Format paragraph")) {
        clearSelection();
      }
    }
    return session.store.subscribe(onDocumentChange);
  }, [formatting, page.id, selection, session]);

  useLayoutEffect(() => {
    if (formatting && formatSelection.ids.length !== range?.members.length) clearSelection();
  }, [formatting, formatSelection, range]);

  useEffect(() => {
    if (!selection) return;
    /** @param event The press target. @returns Nothing. */
    const dismissAway = (event: globalThis.PointerEvent) => {
      if (event.target instanceof Element && event.target.closest("[data-selection-menu], [data-text-style-controls]"))
        return;
      useTextSelection.getState().select(null);
    };
    /** @param event The key pressed. @returns Nothing. */
    const dismissEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const popup = 'button[aria-expanded="true"]:is([aria-label^="Font:"], [aria-label^="Text colour"])';
      const phonePopup = '[role="dialog"]:is([aria-label="Font"], [aria-label="Text colour"])';
      if (formatting && document.querySelector(`[data-text-style-controls] :is(${popup}, ${phonePopup}:not([inert]))`))
        return;
      if (formatting || document.activeElement?.closest("[data-selection-menu], [data-text-style-controls]")) {
        svg.current?.querySelector<SVGRectElement>('[aria-label="Page text layer"]')?.focus({ preventScroll: true });
      }
      useTextSelection.getState().select(null);
    };
    document.addEventListener("pointerdown", dismissAway, true);
    document.addEventListener("keydown", dismissEscape, true);
    return () => {
      document.removeEventListener("pointerdown", dismissAway, true);
      document.removeEventListener("keydown", dismissEscape, true);
    };
  }, [formatting, selection]);
  useEffect(() => {
    if (!selectedBlock || !formatting) return;
    const pending = requestAnimationFrame(() => {
      const toolbar = document.querySelector('[data-text-style-controls] [role="toolbar"]');
      const button =
        toolbar?.querySelector<HTMLElement>('button[tabindex="0"]') ?? toolbar?.querySelector<HTMLElement>("button");
      button?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(pending);
  }, [selectedBlock, formatting]);

  // The page's fresh text (read after a move, as the page redraws) replaces the drag preview.
  const { clear } = drag;
  useEffect(clear, [objects, clear]);

  const touchPointer = useRef(false);
  const press = useRef<{ at: ScreenPoint; time: number; id: number } | null>(null);
  const lastTap = useRef<{ at: ScreenPoint; time: number } | null>(null);
  useEffect(() => {
    /** @returns Nothing. */
    const invalidate = () => {
      request.current++;
    };
    document.addEventListener("pointerdown", invalidate, true);
    return () => {
      invalidate();
      document.removeEventListener("pointerdown", invalidate, true);
    };
  }, [page.id, tool, frame]);

  /**
   * @param at The on-page screen position.
   * Touch edits a text line and zooms empty paper. Desktop double-click inserts on empty paper.
   * @param gesture The action requested by the pointer gesture.
   * @param clickPoint Client coordinates for the caret or zoom anchor.
   * @param outline The outlined line that received the click.
   * @returns Completion of the hit test.
   */
  const editAt = async (
    at: ScreenPoint,
    gesture: "click" | "double" | "zoom",
    clickPoint?: ScreenPoint,
    outline?: PageTextObject,
  ) => {
    const point = screenToPdf(at, frame);
    const ticket = ++request.current;
    const found = await pageHit(session, page.id, point, {
      tool,
      outline,
      pendingCommit: pendingCommit.current,
    }).catch(() => undefined);
    const activeTool = useAnnotationUi.getState().tool;
    if (ticket !== request.current || activeTool !== tool) return;
    if (shouldZoomTap(gesture === "zoom", found) && clickPoint) {
      onEmptyDoubleTap?.(clickPoint);
      return;
    }
    openTextHit(
      found,
      tool === "editText" ? "either" : gesture === "click" ? "line" : "paper",
      (object) => openLine(object, clickPoint),
      () => setAt(at),
    );
  };

  /** @param runs The changed runs. @param offset The committed translation in screen pixels. @returns Nothing. */
  const finish = (runs: readonly TextRun[] | null, offset?: { x: number; y: number }) => {
    const object = editing;
    setEditing((current) => (current === object ? null : current));
    const delta = screenDeltaToPdf(offset ?? { x: 0, y: 0 }, frame);
    if (object) {
      commitPageDraft(session, page.id, object, { runs, delta });
      pendingCommit.current = session.settled();
    }
  };

  /** @param event The released Select pointer. @returns Nothing. */
  function release(event: PointerEvent<SVGRectElement>) {
    const selected = selectText.onPointerUp(event);
    const start = press.current;
    press.current = null;
    if (!start || start.id !== event.pointerId || selected === undefined) return;
    const point = { x: event.clientX, y: event.clientY };
    const distance = Math.hypot(point.x - start.at.x, point.y - start.at.y);
    if (!isEditClick(event.pointerType, distance, event.timeStamp - start.time, selected)) {
      lastTap.current = null;
      return;
    }
    const box = event.currentTarget.getBoundingClientRect();
    const at = { x: point.x - box.left, y: point.y - box.top };
    const previous = lastTap.current;
    const touch = event.pointerType === "touch";
    const twice =
      touch &&
      previous &&
      event.timeStamp - previous.time <= 300 &&
      Math.hypot(point.x - previous.at.x, point.y - previous.at.y) <= 16;
    lastTap.current = touch && !twice ? { at: point, time: event.timeStamp } : null;
    void editAt(at, twice ? "zoom" : "click", point);
  }

  const { clear: clearGesture } = gesture;
  const { select: selectBlock } = blocks;
  useEffect(() => {
    if (!active) return;
    /** @param event The key pressed. @returns Nothing. */
    function escape(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      keyboardSpan.current = null;
      clearGesture();
      selectBlock([]);
    }
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [active, clearGesture, selectBlock]);

  useLayoutEffect(() => {
    if (!range || !focusRange.current) return;
    focusRange.current = false;
    svg.current?.querySelector<SVGRectElement>("[data-text-range]")?.focus();
  }, [range]);

  /** @param event The key. @param lines The focused lines. @returns Nothing. */
  const onKeyDown = (event: KeyboardEvent<SVGElement>, lines: readonly [PageTextObject, ...PageTextObject[]]) => {
    const keyboard = keyboardSpan.current;
    const anchor = keyboard?.anchor ?? lines[0].id;
    if (event.shiftKey && event.key === " ") {
      event.preventDefault();
      keyboardSpan.current = null;
      const ids = toggleId(blocks.ids, anchor);
      blocks.select(ids, ids.length === 1 ? 1 : 2);
      return;
    }
    if (event.shiftKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault();
      const index = ordered.findIndex(({ id }) => id === (keyboard?.end ?? anchor));
      const end = ordered[index + (event.key === "ArrowUp" ? -1 : 1)]?.id;
      if (!end || index < 0) return;
      keyboardSpan.current = { anchor, end };
      focusRange.current = true;
      const ids = spanIds(ordered, anchor, end);
      blocks.select(ids, ids.length === 1 ? 1 : 2);
      return;
    }
    if (lines.length === 1 && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      openLine(lines[0]);
      return;
    }
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    const step = event.shiftKey ? NUDGE_FAR : NUDGE;
    const delta = screenDeltaToPdf({ x: arrow[0] * step, y: arrow[1] * step }, frame);
    move(lines, delta.x, delta.y);
  };

  const actions = useRef({ blocks, gesture, drag, editAt, openLine, onKeyDown });
  useLayoutEffect(() => {
    actions.current = { blocks, gesture, drag, editAt, openLine, onKeyDown };
  });
  const lineHandlers = useMemo(
    () =>
      new Map(
        objects.map((object) => [
          object.id,
          {
            /** @param event The focused frame. @returns Nothing. */
            onFocus(event: React.FocusEvent<SVGRectElement>) {
              if (!event.currentTarget.matches(":focus-visible")) return;
              keyboardSpan.current = null;
              actions.current.blocks.select([object.id]);
            },
            /** @param event The key pressed. @returns Nothing. */
            onKeyDown(event: KeyboardEvent<SVGRectElement>) {
              actions.current.onKeyDown(event, [object]);
            },
            /** @param event The context menu event. @returns Nothing. */
            onContextMenu(event: React.MouseEvent<SVGRectElement>) {
              if (touchPointer.current) event.preventDefault();
            },
            /** @param event The pressed pointer. @returns Nothing. */
            onPointerDown(event: PointerEvent<SVGRectElement>) {
              const { blocks, gesture, drag } = actions.current;
              keyboardSpan.current = null;
              touchPointer.current = event.pointerType === "touch";
              if (touchPointer.current) {
                gesture.startTouch(event, object.id);
                return;
              }
              if (event.button !== 0) return;
              if (event.shiftKey) blocks.select(toggleId(blocks.ids, object.id), 1);
              else {
                blocks.select([object.id]);
                drag.onPointerDown(event, object);
              }
            },
            /** @param event The moved pointer. @returns Nothing. */
            onPointerMove(event: PointerEvent<SVGRectElement>) {
              if (event.pointerType === "touch") actions.current.gesture.update(event);
              else actions.current.drag.onPointerMove(event);
            },
            /** @param event The released pointer. @returns Nothing. */
            onPointerUp(event: PointerEvent<SVGRectElement>) {
              const { gesture, drag, editAt, openLine } = actions.current;
              const point = { x: event.clientX, y: event.clientY };
              if (event.pointerType === "touch") {
                if (gesture.release(event)) openLine(object, point);
                return;
              }
              if (!drag.onPointerUp(event)) return;
              if (!svg.current) return;
              const rect = svg.current.getBoundingClientRect();
              void editAt({ x: point.x - rect.left, y: point.y - rect.top }, "click", point, object);
            },
            /** @param event The cancelled pointer. @returns Nothing. */
            onPointerCancel(event: PointerEvent<SVGRectElement>) {
              actions.current.gesture.cancel(event);
              actions.current.drag.onPointerCancel(event);
            },
          },
        ]),
      ),
    [objects],
  );

  const hidden = new Set(editing ? [editing.id] : drag.moving?.lines.map(({ id }) => id));

  return (
    <>
      <svg ref={svg} className="pointer-events-none absolute inset-0 overflow-visible" width={width} height={height}>
        {(tool === "select" || tool === "editText") && (
          <rect
            x={0}
            y={0}
            width={width}
            height={height}
            role={tool === "select" ? "group" : undefined}
            aria-label={tool === "select" ? "Page text layer" : undefined}
            tabIndex={tool === "select" ? 0 : undefined}
            aria-description={tool === "select" ? "Drag or use Shift and arrow keys to select lines" : undefined}
            fill="transparent"
            className="pointer-events-auto cursor-text"
            onDoubleClick={(event) => {
              if (touchPointer.current) return;
              if (event.target !== event.currentTarget) return;
              const rect = event.currentTarget.getBoundingClientRect();
              void editAt({ x: event.clientX - rect.left, y: event.clientY - rect.top }, "double", {
                x: event.clientX,
                y: event.clientY,
              });
            }}
            onKeyDown={tool === "select" ? selectText.onKeyDown : undefined}
            onPointerDown={(event) => {
              if (active) {
                keyboardSpan.current = null;
                gesture.startMarquee(event);
              }
              if (tool !== "select") return;
              touchPointer.current = event.pointerType === "touch";
              press.current = {
                at: { x: event.clientX, y: event.clientY },
                time: event.timeStamp,
                id: event.pointerId,
              };
              selectText.onPointerDown(event);
            }}
            onPointerMove={active ? gesture.update : selectText.onPointerMove}
            onPointerUp={active ? gesture.release : release}
            onPointerCancel={(event) => {
              if (active) gesture.cancel(event);
              if (tool !== "select") return;
              lastTap.current = null;
              press.current = null;
              selectText.onPointerCancel();
            }}
          />
        )}
        {active &&
          objects.map((object) => (
            <ParagraphFrame
              key={object.id}
              bounds={object.bounds}
              {...{ [TEXT_LINE_ATTRIBUTE]: object.id, [TEXT_BASELINE_ATTRIBUTE]: screenBoxOf(object, frame).baseline }}
              text={object.text}
              frame={frame}
              hidden={hidden.has(object.id)}
              selected={selected.has(object.id)}
              withinRange={!!range && selected.has(object.id)}
              onActivate={
                /** @returns Nothing. */
                () => actions.current.openLine(object)
              }
              {...lineHandlers.get(object.id)}
            />
          ))}
        {active && range && (
          <ParagraphFrame
            bounds={range.bounds}
            text=""
            frame={frame}
            rangeId={range.id}
            selected
            hidden={range.members.every(({ id }) => hidden.has(id))}
            onKeyDown={(event) => onKeyDown(event, range.members)}
            onPointerDown={(event) => drag.onPointerDown(event, range.members[0], range.members)}
            onPointerMove={drag.onPointerMove}
            onPointerUp={drag.onPointerUp}
            onPointerCancel={drag.onPointerCancel}
          />
        )}
        {gesture.marquee && active && (
          <rect {...gesture.marquee} className="pointer-events-none fill-paper-focus/8 stroke-paper-focus" />
        )}
      </svg>
      <span className="sr-only" aria-live="polite">
        {range ? `${range.members.length} ${range.members.length === 1 ? "line" : "lines"} selected` : ""}
      </span>
      {drag.moving && (
        <DraggedText pageId={page.id} objects={drag.moving.lines} offset={drag.moving.offset} frame={frame} />
      )}
      {showPhoneBlock && (
        <PhoneBlockControls
          key={selectedBlock}
          pageId={page.id}
          revision={page.revision}
          paragraphOpenByDefault={formatting}
          onDone={formatting ? clearSelection : () => blocks.select([])}
        />
      )}
      {selectedBlock && !showPhoneBlock && (
        <BlockControls
          paragraphId={selectedBlock}
          pageId={page.id}
          revision={page.revision}
          paragraphOpenByDefault={formatting}
        />
      )}
      {drag.guides && <SnapGuides guides={drag.guides} />}
      {tool === "select" && (
        <SelectedText
          pageId={page.id}
          frame={frame}
          width={width}
          height={height}
          bounds={formatting ? range?.bounds : selectionBounds}
          paragraphId={formatting ? selectedBlock : null}
          formatting={formatting}
          onFormat={lineIds.length ? openFormat : undefined}
        />
      )}
      {at && tool === "select" && (
        <Suspense fallback={null}>
          <NewTextEditor at={at} pageId={page.id} revision={page.revision} frame={frame} onDone={() => setAt(null)} />
        </Suspense>
      )}
      {editing && (
        <PageTextEditor
          key={editing.id}
          object={editing}
          pageId={page.id}
          revision={page.revision}
          clickPoint={editPoint}
          frame={frame}
          onPendingCommit={(commit) => {
            pendingCommit.current = commit;
          }}
          onDone={finish}
        />
      )}
    </>
  );
}
