import { isEditClick, openTextHit, pageHit } from "./page-hit";
import { commitPageDraft, commitParagraphDraft } from "./draft-commands";
import { shouldZoomTap } from "../viewer/use-pinch-zoom";
import {
  groupParagraphs,
  lineAtPoint,
  movePageTextGroup,
  pageFrame,
  type PageTextParagraph,
  screenDeltaToPdf,
  screenToPdf,
  type PageTextObject,
  type ScreenPoint,
  type TextRun,
} from "@pdf-editor/core";
import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { useEditorServices } from "../../editor/hooks";
import { useAnnotationUi } from "../../state/annotation-store";
import { usePageTextObjects } from "../annotations/use-page-annotations";
import type { PageDrawInfo } from "../viewer/use-page-geometry";
import { DraggedText } from "./DraggedText";
import { PageTextEditor } from "./PageTextEditor";
import { ParagraphEditor, type ParagraphResult } from "./ParagraphEditor";
import { ParagraphFrame } from "./ParagraphFrame";
import { SelectedText } from "./SelectedText";
import { useSelectText } from "./use-select-text";
import { useTextDrag } from "./use-text-drag";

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
 * every piece of text is outlined: click to change it, drag (or use the arrow keys) to move it.
 * Sits under the annotation layer, which only catches presses on annotations.
 * @param props The page, the zoom and the page's on-screen size.
 * @returns An SVG the size of the page, plus the editor or drag preview when active.
 */
export function PageTextLayer({ page, zoom, width, height, onEmptyDoubleTap }: PageTextLayerProps) {
  const { session } = useEditorServices();
  const tool = useAnnotationUi((state) => state.tool);
  const frame = useMemo(
    () => pageFrame(page.sourceGeometry, page.rotation, zoom),
    [page.sourceGeometry, page.rotation, zoom],
  );
  const objects = usePageTextObjects(page.id, page.revision, tool === "editText");
  const paragraphs = useMemo(() => groupParagraphs(objects), [objects]);
  const [editing, setEditing] = useState<PageTextObject | null>(null);
  const [editingParagraph, setEditingParagraph] = useState<readonly PageTextObject[] | null>(null);
  const [editPoint, setEditPoint] = useState<ScreenPoint | undefined>();

  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const pendingCommit = useRef<Promise<void> | undefined>(undefined);
  const request = useRef(0);
  /**
   * Opens the paragraph the line belongs to, or just the line when it stands alone.
   * @param object The line that was hit.
   * @returns Completion once the editor is chosen.
   */
  const openEditor = async (object: PageTextObject) => {
    const all = objects.length ? objects : await session.readTextObjects(page.id).catch(() => []);
    const paragraph = groupParagraphs(all).find(({ lineIds }) => lineIds.includes(object.id));
    const lines = paragraph ? all.filter(({ id }) => paragraph.lineIds.includes(id)) : [];
    if (lines.length > 1) setEditingParagraph(lines);
    else setEditing(object);
  };
  const move = (lines: readonly PageTextObject[], dx: number, dy: number) =>
    session.dispatch((content) => movePageTextGroup(content, page.id, lines, { dx, dy }));
  const drag = useTextDrag(
    frame,
    move,
    tool === "editText"
      ? (object, point) => {
          setEditPoint(point);
          void openEditor(object);
        }
      : undefined,
  );
  const selectText = useSelectText(page.id, frame);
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
   * @param outline The outlined line that received the double-click.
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
      (object) => {
        setEditPoint(clickPoint);
        void openEditor(object);
      },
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

  /**
   * @param result The new paragraph, or null.
   * @param offset The committed translation in screen pixels.
   * @returns Nothing.
   */
  const finishParagraph = (result: ParagraphResult | null, offset?: { x: number; y: number }) => {
    const lines = editingParagraph;
    setEditingParagraph((current) => (current === lines ? null : current));
    if (!lines) return;
    const delta = screenDeltaToPdf(offset ?? { x: 0, y: 0 }, frame);
    commitParagraphDraft(session, page.id, lines, { result, delta });
    pendingCommit.current = session.settled();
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

  /** @param paragraph The paragraph. @returns Its lines, top to bottom. */
  const linesOf = (paragraph: PageTextParagraph) => objects.filter((object) => paragraph.lineIds.includes(object.id));

  /** @param event The key. @param paragraph The focused paragraph. @returns Nothing. */
  const onKeyDown = (event: KeyboardEvent<SVGElement>, paragraph: PageTextParagraph) => {
    const lines = linesOf(paragraph);
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setEditPoint(undefined);
      if (lines.length > 1) setEditingParagraph(lines);
      else setEditing(lines[0] ?? null);
      return;
    }
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    const step = event.shiftKey ? NUDGE_FAR : NUDGE;
    const delta = screenDeltaToPdf({ x: arrow[0] * step, y: arrow[1] * step }, frame);
    move(lines, delta.x, delta.y);
  };

  /** @param event The pointer event on a frame. @param paragraph The paragraph. @returns The line under the pointer. */
  const lineUnder = (event: MouseEvent<SVGElement>, paragraph: PageTextParagraph) => {
    const box = event.currentTarget.ownerSVGElement?.getBoundingClientRect();
    const at = { x: event.clientX - (box?.left ?? 0), y: event.clientY - (box?.top ?? 0) };
    return lineAtPoint(objects, paragraph, screenToPdf(at, frame)) ?? objects[0]!;
  };

  const hidden = editing?.id ?? editingParagraph?.[0]?.id ?? drag.moving?.object.id;

  return (
    <>
      <svg className="pointer-events-none absolute inset-0 overflow-visible" width={width} height={height}>
        {(tool === "select" || tool === "editText") && (
          <rect
            x={0}
            y={0}
            width={width}
            height={height}
            role={tool === "select" ? "group" : undefined}
            aria-label={tool === "select" ? "Page text layer" : undefined}
            aria-description={tool === "select" ? "Click to edit, drag to select" : undefined}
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
            {...(tool === "select" ? selectText : {})}
            onPointerDown={(event) => {
              if (tool !== "select") return;
              touchPointer.current = event.pointerType === "touch";
              press.current = {
                at: { x: event.clientX, y: event.clientY },
                time: event.timeStamp,
                id: event.pointerId,
              };
              selectText.onPointerDown(event);
            }}
            onPointerUp={tool === "select" ? release : undefined}
            onPointerCancel={() => {
              if (tool !== "select") return;
              lastTap.current = null;
              press.current = null;
              selectText.onPointerCancel();
            }}
          />
        )}
        {tool === "editText" &&
          paragraphs.map((paragraph) => {
            const lines = linesOf(paragraph);
            return (
              <ParagraphFrame
                key={paragraph.id}
                paragraph={paragraph}
                text={lines.map((line) => line.text).join(" ")}
                frame={frame}
                hidden={hidden !== undefined && paragraph.lineIds.includes(hidden)}
                onDoubleClick={(event) => {
                  event.stopPropagation();
                  const rect = event.currentTarget.ownerSVGElement?.getBoundingClientRect();
                  if (rect) {
                    const at = { x: event.clientX - rect.left, y: event.clientY - rect.top };
                    void editAt(at, "double", { x: event.clientX, y: event.clientY }, lineUnder(event, paragraph));
                  }
                }}
                onKeyDown={(event) => onKeyDown(event, paragraph)}
                onPointerDown={(event) => drag.onPointerDown(event, lineUnder(event, paragraph), lines)}
                onPointerMove={drag.onPointerMove}
                onPointerUp={drag.onPointerUp}
                onPointerCancel={drag.onPointerCancel}
              />
            );
          })}
      </svg>
      {drag.moving && (
        <DraggedText pageId={page.id} objects={drag.moving.lines} offset={drag.moving.offset} frame={frame} />
      )}
      {tool === "select" && <SelectedText pageId={page.id} frame={frame} width={width} height={height} />}
      {at && tool === "select" && (
        <Suspense fallback={null}>
          <NewTextEditor at={at} pageId={page.id} revision={page.revision} frame={frame} onDone={() => setAt(null)} />
        </Suspense>
      )}
      {editingParagraph && (
        <ParagraphEditor
          key={editingParagraph[0]!.id}
          lines={editingParagraph}
          pageId={page.id}
          revision={page.revision}
          clickPoint={editPoint}
          frame={frame}
          onPendingCommit={(commit) => {
            pendingCommit.current = commit;
          }}
          onDone={finishParagraph}
        />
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
