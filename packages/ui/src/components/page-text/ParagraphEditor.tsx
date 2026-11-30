import {
  CSS_PIXELS_PER_POINT,
  paragraphLayoutOf,
  paragraphRuns,
  pdfRectToScreen,
  pdfToScreen,
  type PageFrame,
  type PageTextObject,
  type ParagraphLayout,
  type ScreenPoint,
  type TextRun,
} from "@pdf-editor/core";
import { AutoFocusPlugin } from "@lexical/react/LexicalAutoFocusPlugin";
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { SelectionAlwaysOnDisplay } from "@lexical/react/LexicalSelectionAlwaysOnDisplay";
import {
  $getNearestNodeFromDOMNode,
  $getRoot,
  $isTextNode,
  COMMAND_PRIORITY_HIGH,
  INSERT_LINE_BREAK_COMMAND,
  INSERT_PARAGRAPH_COMMAND,
  type LexicalEditor,
} from "lexical";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useEditorServices } from "../../editor/hooks";
import { useFrameMove } from "../text-format/FrameEdges";
import { PageTextCover } from "../text-format/PageTextCover";
import { documentChoiceId } from "../text-format/font-model";
import {
  $loadPageTextRuns,
  editedPageTextRuns,
  FAMILIES,
  samePageTextRuns,
  type RunStyle,
} from "../text-format/text-runs";
import { useTextStyleDraft } from "../text-format/use-text-style";
import { caretAtPoint, collapsedTextSelection } from "./caret-at-point";
import { registerEditFonts, useSourceFaces } from "./edit-fonts";
import { PageTextControls } from "./PageTextControls";
import { baselineInLine, longestWord, paragraphArea, runFont } from "./paragraph-metrics";
import { PAD, useEditorBackground } from "./use-editor-background";
import { WidthHandle } from "./WidthHandle";

/** What a finished paragraph edit asks to write. */
export interface ParagraphResult {
  readonly runs: readonly TextRun[];
  readonly layout: ParagraphLayout;
}

interface ParagraphEditorProps {
  /** The paragraph's lines, top to bottom. */
  readonly lines: readonly PageTextObject[];
  readonly frame: PageFrame;
  readonly pageId: string;
  readonly revision: number;
  readonly clickPoint?: ScreenPoint;
  /** @param commit Completion of font registration and draft dispatch. @returns Nothing. */
  onPendingCommit?(commit: Promise<void>): void;
  /**
   * @param result The new text and layout, or null when nothing changed or on cancel.
   * @param offset The committed translation in screen pixels.
   * @returns Nothing.
   */
  onDone(result: ParagraphResult | null, offset?: { x: number; y: number }): void;
}

/** How far each side of the frame has been dragged, in screen pixels (left: right is positive). */
interface Shift {
  readonly left: number;
  readonly right: number;
}

const NO_SHIFT: Shift = { left: 0, right: 0 };

/**
 * Opens a whole paragraph as one soft-wrapped text, with the paragraph's own width, line pitch and indent.
 * @param props The lines, page geometry and completion callback.
 * @returns The in-place editor and its formatting controls.
 */
export function ParagraphEditor(props: ParagraphEditorProps) {
  const { lines, pageId } = props;
  const { session } = useEditorServices();
  const [first] = lines;
  const [defaults] = useState<RunStyle>(() => ({
    fontFamily: first!.style.family === "serif" ? "Times" : first!.style.family === "mono" ? "Courier" : "Helvetica",
    fontSize: first!.fontSize,
    color: first!.color,
    bold: first!.style.bold,
    italic: first!.style.italic,
    underline: false,
  }));
  const [source] = useState(() => paragraphRuns(lines));
  const [layout] = useState(() => paragraphLayoutOf(lines));
  return (
    <LexicalComposer
      initialConfig={{
        namespace: "ExistingPageParagraph",
        theme: { text: { bold: "font-bold", italic: "italic", underline: "underline" } },
        editorState: () => $loadPageTextRuns(source, (id) => documentChoiceId(session, pageId, id)),
        onError: (error) => {
          throw error;
        },
      }}
    >
      <Draft {...props} source={source} defaults={defaults} layout={layout} />
    </LexicalComposer>
  );
}

/**
 * Puts the caret where the paragraph was tapped.
 * @param editor The editor.
 * @param clickPoint The tapped client point.
 * @param ready Whether the page's faces have loaded, which can change the wrapping.
 * @returns Nothing.
 */
function useCaretAtTap(editor: LexicalEditor, clickPoint: ScreenPoint | undefined, ready: boolean): void {
  useLayoutEffect(() => {
    const root = editor.getRootElement();
    if (!clickPoint || !root) return;
    const caret = caretAtPoint(document, root, clickPoint);
    editor.update(() => {
      if (caret?.kind === "start") $getRoot().selectStart();
      else if (caret?.kind === "end") $getRoot().selectEnd();
      else if (caret) {
        const node = $getNearestNodeFromDOMNode(caret.node);
        if (!$isTextNode(node)) return;
        const { anchorOffset, focusOffset } = collapsedTextSelection(caret.offset, caret.node.textContent?.length ?? 0);
        node.select(anchorOffset, focusOffset);
      }
    });
  }, [clickPoint, editor, ready]);
}

/**
 * Finishes on Enter, and treats pasted line breaks as spaces: a paragraph is one flow of text.
 * @param editor The editor.
 * @param finish Ends the edit.
 * @returns Nothing.
 */
function useSingleFlow(editor: LexicalEditor, finish: (keep: boolean) => void): void {
  useEffect(() => {
    /** @returns Whether the browser's Enter action was handled. */
    const enter = () => {
      queueMicrotask(() => finish(true));
      return true;
    };
    const lineBreak = editor.registerCommand(INSERT_LINE_BREAK_COMMAND, enter, COMMAND_PRIORITY_HIGH);
    const paragraph = editor.registerCommand(INSERT_PARAGRAPH_COMMAND, enter, COMMAND_PRIORITY_HIGH);
    return () => {
      lineBreak();
      paragraph();
    };
  }, [editor, finish]);
}

/**
 * Draws the paragraph draft over the page and commits or discards it as a unit.
 * @param props The page, source runs, defaults, layout and completion callback.
 * @returns The editable paragraph, its width handles and live style controls.
 */
function Draft({
  lines,
  frame,
  pageId,
  revision,
  clickPoint,
  onPendingCommit,
  onDone,
  source,
  defaults,
  layout,
}: ParagraphEditorProps & {
  readonly source: readonly TextRun[];
  readonly defaults: RunStyle;
  readonly layout: ParagraphLayout;
}) {
  const movement = useFrameMove();
  const [editor] = useLexicalComposerContext();
  const { session } = useEditorServices();
  const overlay = useRef<HTMLDivElement>(null);
  const finished = useRef(false);
  const [shift, setShift] = useState<Shift>(NO_SHIFT);
  const shiftRef = useRef<Shift>(NO_SHIFT);
  const minimum = useRef(0);
  const scale = frame.zoom * CSS_PIXELS_PER_POINT;
  const area = paragraphArea(lines, layout);
  const box = pdfRectToScreen(area, frame);
  const baselineY = pdfToScreen({ x: area.x, y: layout.baseline }, frame).y;
  const resizable = frame.rotation === 0;
  const textWidth = box.width + shift.right - shift.left;
  useTextStyleDraft(editor, pageId, defaults, true);
  const facesReady = useSourceFaces(session, pageId, source);
  const background = useEditorBackground(overlay, box, defaults.color);
  useCaretAtTap(editor, clickPoint, facesReady);

  useLayoutEffect(() => {
    const ctx = document.createElement("canvas").getContext("2d");
    const root = editor.getRootElement();
    if (!ctx || !root) return;
    const fontOf = (run: TextRun) =>
      runFont(run, scale, defaults.fontFamily, (id) => documentChoiceId(session, pageId, id));
    const pitch = layout.pitch * scale;
    const size = source[0]?.fontSize ?? defaults.fontSize;
    const inLine = baselineInLine(ctx, fontOf(source[0]!), pitch, size * scale);
    root.style.top = `${baselineY - box.top + PAD - inLine}px`;
    minimum.current = longestWord(ctx, source, fontOf);
  }, [baselineY, box.top, defaults, editor, facesReady, layout.pitch, pageId, scale, session, source]);

  /** @param next The wanted shift of a side. @returns Nothing. */
  const reshape = useCallback(
    (next: Shift) => {
      const slack = box.width - minimum.current;
      const left = Math.min(next.left, slack + next.right);
      const right = Math.max(next.right, left - slack);
      shiftRef.current = { left, right };
      setShift(shiftRef.current);
    },
    [box.width],
  );

  /** @param keep Whether to commit the draft. @returns Nothing. */
  const finish = useCallback(
    (keep: boolean) => {
      if (finished.current) return;
      finished.current = true;
      const runs = keep ? editedPageTextRuns(editor.getEditorState(), source, defaults) : null;
      const { left, right } = shiftRef.current;
      const resized = left !== 0 || right !== 0;
      if (!runs || (samePageTextRuns(source, runs) && !resized)) {
        onDone(null, keep ? movement.offsetRef.current : undefined);
        return;
      }
      const moved = {
        ...layout,
        firstLeft: layout.firstLeft + left / scale,
        restLeft: layout.restLeft + left / scale,
        right: layout.right + right / scale,
      };
      const commit = registerEditFonts(session, pageId, runs).then(() =>
        onDone({ runs, layout: moved }, movement.offsetRef.current),
      );
      onPendingCommit?.(commit);
    },
    [defaults, editor, layout, movement.offsetRef, onDone, onPendingCommit, pageId, scale, session, source],
  );
  useSingleFlow(editor, finish);

  const indent = layout.firstLeft - layout.restLeft;
  return (
    <div
      ref={overlay}
      data-page-text-editor=""
      data-annotation=""
      className="absolute z-4"
      style={{ left: box.left - PAD + shift.left + movement.offset.x, top: box.top - PAD + movement.offset.y }}
    >
      {(movement.offset.x !== 0 || movement.offset.y !== 0) && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute"
          style={{
            left: -movement.offset.x - shift.left,
            top: -movement.offset.y,
            width: box.width + 2 * PAD,
            height: box.height + 2 * PAD,
            backgroundColor: background,
          }}
        />
      )}
      <PageTextCover
        background={background}
        width={textWidth + 2 * PAD}
        height={box.height + 2 * PAD}
        style={
          {
            "--pdf-text-scale": `${scale}px`,
            paddingInline: PAD,
            transform: frame.rotation ? `rotate(${frame.rotation}deg)` : undefined,
            fontSize: defaults.fontSize * scale,
            lineHeight: `${layout.pitch * scale}px`,
            fontFamily: FAMILIES[defaults.fontFamily].css,
          } as CSSProperties
        }
        onKeyDownCapture={(event) => {
          if (event.nativeEvent.isComposing || (event.key !== "Escape" && event.key !== "Enter")) return;
          event.preventDefault();
          event.stopPropagation();
          finish(event.key === "Enter");
        }}
      >
        {movement.edges}
        <div className="relative self-start" style={{ width: textWidth }}>
          <RichTextPlugin
            contentEditable={
              <ContentEditable
                aria-label="Paragraph text"
                aria-multiline
                enterKeyHint="done"
                spellCheck
                className="relative min-w-full whitespace-pre-wrap caret-paper-focus outline-none"
                style={{ paddingLeft: (layout.restLeft - area.x) * scale, textIndent: indent * scale }}
              />
            }
            ErrorBoundary={LexicalErrorBoundary}
          />
        </div>
        <SelectionAlwaysOnDisplay />
        <AutoFocusPlugin />
        {resizable && (
          <>
            <WidthHandle side="left" shift={shift.left} onShift={(left) => reshape({ ...shift, left })} />
            <WidthHandle side="right" shift={shift.right} onShift={(right) => reshape({ ...shift, right })} />
          </>
        )}
      </PageTextCover>
      <PageTextControls editor={editor} pageId={pageId} revision={revision} offset={movement.offset} finish={finish} />
    </div>
  );
}
