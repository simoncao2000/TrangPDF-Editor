import { useFrameMove } from "../text-format/FrameEdges";
import {
  CSS_PIXELS_PER_POINT,
  pdfToScreen,
  pdfRectToScreen,
  sameRunStyle,
  type PageFrame,
  type PageTextObject,
  type TextRun,
  type ScreenPoint,
} from "@pdf-editor/core";
import { AutoFocusPlugin } from "@lexical/react/LexicalAutoFocusPlugin";
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { SelectionAlwaysOnDisplay } from "@lexical/react/LexicalSelectionAlwaysOnDisplay";
import {
  $getSelection,
  $getRoot,
  $getNearestNodeFromDOMNode,
  $isRangeSelection,
  $isTextNode,
  COMMAND_PRIORITY_HIGH,
  INSERT_LINE_BREAK_COMMAND,
  INSERT_PARAGRAPH_COMMAND,
  PASTE_COMMAND,
} from "lexical";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useEditorServices } from "../../editor/hooks";
import { documentChoiceId } from "../text-format/font-model";
import { fitEditorRuns, measureSource } from "../text-format/run-fit";
import { PageTextCover } from "../text-format/PageTextCover";
import {
  $loadPageTextRuns,
  editedPageTextRuns,
  FAMILIES,
  samePageTextRuns,
  type RunStyle,
} from "../text-format/text-runs";
import { useTextStyleDraft } from "../text-format/use-text-style";
import { PAD, useEditorBackground } from "./use-editor-background";
import { caretAtPoint, collapsedTextSelection } from "./caret-at-point";
import { registerEditFonts, useSourceFaces } from "./edit-fonts";
import { PageTextControls } from "./PageTextControls";

interface PageTextEditorProps {
  readonly object: PageTextObject;
  readonly frame: PageFrame;
  readonly pageId: string;
  readonly revision: number;
  readonly clickPoint?: ScreenPoint;
  /** @param commit Completion of font registration and draft dispatch. @returns Nothing. */
  onPendingCommit?(commit: Promise<void>): void;
  /** @param runs The edited line, or null on cancel. @returns Nothing. */
  onDone(runs: readonly TextRun[] | null, offset?: { x: number; y: number }): void;
}

/**
 * Opens the PDF line in Lexical, keeping its source run boundaries for the edit command.
 * @param props The original line, page geometry and completion callback.
 * @returns The in-place editor and its formatting controls.
 */
export function PageTextEditor(props: PageTextEditorProps) {
  const { object, pageId } = props;
  const { session } = useEditorServices();
  const [defaults] = useState<RunStyle>(() => ({
    fontFamily: object.style.family === "serif" ? "Times" : object.style.family === "mono" ? "Courier" : "Helvetica",
    fontSize: object.fontSize,
    color: object.color,
    bold: object.style.bold,
    italic: object.style.italic,
    underline: false,
  }));
  const [source] = useState(() => (object.runs?.length ? object.runs : [{ ...defaults, text: object.text }]));

  return (
    <LexicalComposer
      initialConfig={{
        namespace: "ExistingPageText",
        theme: { text: { bold: "font-bold", italic: "italic", underline: "underline" } },
        editorState: () => $loadPageTextRuns(source, (id) => documentChoiceId(session, pageId, id)),
        onError: (error) => {
          throw error;
        },
      }}
    >
      <Draft {...props} source={source} defaults={defaults} />
    </LexicalComposer>
  );
}

/**
 * Draws the draft over the page and commits or discards the line as a unit.
 * @param props The page, source runs, defaults and completion callback.
 * @returns The editable line and its live style controls.
 */
function Draft({
  object,
  frame,
  pageId,
  revision,
  clickPoint,
  onPendingCommit,
  onDone,
  source,
  defaults,
}: PageTextEditorProps & {
  readonly source: readonly TextRun[];
  readonly defaults: RunStyle;
}) {
  const movement = useFrameMove();
  const [editor] = useLexicalComposerContext();
  const { session } = useEditorServices();
  const overlay = useRef<HTMLDivElement>(null);
  const finished = useRef(false);
  const scale = frame.zoom * CSS_PIXELS_PER_POINT;
  const box = pdfRectToScreen(object.bounds, frame);
  const width = object.bounds.width * scale + 2 * PAD;
  const height = object.bounds.height * scale + 2 * PAD;
  useTextStyleDraft(editor, pageId, defaults, true);
  const facesReady = useSourceFaces(session, pageId, source);
  const marker = useRef<HTMLSpanElement>(null);
  const background = useEditorBackground(overlay, box, object.color);

  useLayoutEffect(() => {
    if (!clickPoint) return;
    const root = editor.getRootElement();
    if (!root) return;
    const caret = caretAtPoint(document, root, clickPoint);
    editor.update(() => {
      if (!caret || caret.kind === "start" || caret.kind === "end") {
        if (caret?.kind === "start") $getRoot().selectStart();
        else if (caret?.kind === "end") $getRoot().selectEnd();
        return;
      }
      const lexicalNode = $getNearestNodeFromDOMNode(caret.node);
      if (!$isTextNode(lexicalNode)) return;
      const domLength = caret.node.textContent?.length ?? 0;
      const selection = collapsedTextSelection(caret.offset, domLength);
      lexicalNode.select(selection.anchorOffset, selection.focusOffset);
    });
  }, [clickPoint, editor, facesReady]);

  useLayoutEffect(() => {
    const ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) return;
    const metrics = measureSource(
      ctx,
      source.map((run) => {
        const id = run.font?.kind === "embedded" && run.font.documentFontId;
        const face = id ? `pdf-face-${documentChoiceId(session, pageId, id)}, ` : "";
        const family = FAMILIES[run.fontFamily ?? defaults.fontFamily].css;
        const style = run.italic ? "italic" : "normal";
        const font = `${style} ${run.bold ? 700 : 400} ${run.fontSize * scale}px ${face}${family}`;
        return { text: run.text, font, originalWidth: run.originalWidth };
      }),
      scale,
    );
    const baselinePoint = source[0]?.baseline;
    const baseline = baselinePoint ? pdfToScreen(baselinePoint, frame).y - box.top + PAD : height / 2;

    /** @returns Nothing. */
    const fit = () => {
      const root = editor.getRootElement();
      if (!root || !marker.current) return;
      fitEditorRuns(root, ctx, metrics, width - 2 * PAD);
      root.style.top = `${baseline - marker.current.offsetTop}px`;
    };
    fit();
    return editor.registerUpdateListener(({ dirtyElements, dirtyLeaves }) => {
      if (dirtyElements.size || dirtyLeaves.size) fit();
    });
  }, [box.top, defaults.fontFamily, editor, facesReady, frame, height, pageId, scale, session, source, width]);

  /** @param keep Whether to commit the draft. @returns Nothing. */
  const finish = useCallback(
    (keep: boolean) => {
      if (finished.current) return;
      finished.current = true;
      const runs = keep ? editedPageTextRuns(editor.getEditorState(), source, defaults) : null;
      if (!runs || samePageTextRuns(source, runs)) {
        onDone(null, keep ? movement.offsetRef.current : undefined);
        return;
      }
      const changed = runs.filter((run) => !source.some((old) => old.text === run.text && sameRunStyle(old, run)));
      if (changed.length) {
        const commit = registerEditFonts(session, pageId, changed).then(() => onDone(runs, movement.offsetRef.current));
        onPendingCommit?.(commit);
      } else onDone(runs, movement.offsetRef.current);
    },
    [defaults, editor, movement.offsetRef, onDone, onPendingCommit, pageId, session, source],
  );

  useEffect(() => {
    const paste = editor.registerCommand(
      PASTE_COMMAND,
      (event) => {
        const selection = $getSelection();
        if (!$isRangeSelection(selection) || !("clipboardData" in event) || !event.clipboardData) return false;
        event.preventDefault();
        selection.insertText(
          event.clipboardData
            .getData("text/plain")
            .replace(/\r\n?|\n/g, " ")
            .replaceAll("\0", ""),
        );
        return true;
      },
      COMMAND_PRIORITY_HIGH,
    );
    /** @returns Whether the browser's Enter action was handled. */
    const enter = () => {
      queueMicrotask(() => finish(true));
      return true;
    };
    const lineBreak = editor.registerCommand(INSERT_LINE_BREAK_COMMAND, enter, COMMAND_PRIORITY_HIGH);
    const paragraph = editor.registerCommand(INSERT_PARAGRAPH_COMMAND, enter, COMMAND_PRIORITY_HIGH);
    return () => {
      paste();
      lineBreak();
      paragraph();
    };
  }, [editor, finish]);

  return (
    <div
      ref={overlay}
      data-page-text-editor=""
      data-annotation=""
      className="absolute z-4"
      style={{ left: box.left - PAD + movement.offset.x, top: box.top - PAD + movement.offset.y }}
    >
      {(movement.offset.x !== 0 || movement.offset.y !== 0) && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute"
          style={{
            left: -movement.offset.x,
            top: -movement.offset.y,
            width: box.width + 2 * PAD,
            height: box.height + 2 * PAD,
            backgroundColor: background,
          }}
        />
      )}
      <PageTextCover
        background={background}
        width={width}
        height={height}
        style={
          {
            "--pdf-text-scale": `${scale}px`,
            left: (box.width + 2 * PAD - width) / 2,
            top: (box.height + 2 * PAD - height) / 2,
            paddingInline: PAD,
            transform: frame.rotation ? `rotate(${frame.rotation}deg)` : undefined,
            fontSize: defaults.fontSize * scale,
            lineHeight: 1,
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
        <div className="relative flex items-baseline self-start [&>div:first-child]:self-start">
          <span ref={marker} aria-hidden="true" className="w-0 shrink-0" />
          <RichTextPlugin
            contentEditable={
              <ContentEditable
                aria-label="Page text"
                aria-multiline={false}
                enterKeyHint="done"
                spellCheck
                className="relative min-w-full whitespace-pre caret-paper-focus outline-none"
              />
            }
            ErrorBoundary={LexicalErrorBoundary}
          />
        </div>
        <SelectionAlwaysOnDisplay />
        <AutoFocusPlugin />
      </PageTextCover>
      <PageTextControls editor={editor} pageId={pageId} revision={revision} offset={movement.offset} finish={finish} />
    </div>
  );
}
