import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { LexicalEditor } from "lexical";
import { useMediaQuery, WIDE_LAYOUT_QUERY } from "../../hooks/use-media-query";
import { anchorOf, type Anchor } from "../text-format/draft-geometry";
import { FormatBar, type FormatPanel } from "../text-format/FormatBar";
import { TextStyleMenu } from "../text-format/TextStyleMenu";
import { useMenuPresence } from "../text-format/use-menu-presence";
import { useTextPageColors } from "../text-format/use-text-page-colors";
import { focusPageTextDraft, useTextStyle, type FormatToggle } from "../text-format/use-text-style";

/**
 * Positions the shared text controls and keeps interactions with them inside the draft.
 * @param props The editor, page, revision and completion callback.
 * @returns A floating bar on desktop or keyboard dock on phones.
 */
export function PageTextControls({
  editor,
  pageId,
  revision,
  finish,
  offset,
}: {
  readonly offset: { x: number; y: number };
  readonly editor: LexicalEditor;
  readonly pageId: string;
  readonly revision: number;
  finish(keep: boolean): void;
}) {
  const wide = useMediaQuery(WIDE_LAYOUT_QUERY);
  const { style, selectionText, blockText, setStyle } = useTextStyle();
  const pageColors = useTextPageColors(pageId, revision);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [panel, setPanel] = useState<FormatPanel | null>(null);
  const mountedPanel = useMenuPresence(panel, wide);
  const controls = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const editorFocused = useRef(false);

  useLayoutEffect(() => {
    /** @returns Nothing. */
    const position = () => {
      const root = editor.getRootElement();
      if (!root) return;
      const next = anchorOf(root);
      const focused = document.activeElement?.closest("[data-text-style-controls]");
      setAnchor((previous) => (previous && focused ? { ...previous, dock: next.dock } : next));
    };
    position();
    const stop = editor.registerUpdateListener(position);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    document.addEventListener("selectionchange", position);
    window.visualViewport?.addEventListener("resize", position);
    window.visualViewport?.addEventListener("scroll", position);
    return () => {
      stop();
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      document.removeEventListener("selectionchange", position);
      window.visualViewport?.removeEventListener("resize", position);
      window.visualViewport?.removeEventListener("scroll", position);
    };
  }, [editor, offset]);

  useEffect(() => {
    /** @param event The outside interaction. @returns Nothing. */
    const outside = (event: Event) => {
      if (!(event.target instanceof Element) || controls.current?.contains(event.target)) return;
      if (event.target.closest("[data-text-style-controls], [data-page-text-editor]")) {
        if (event.type === "pointerdown") setPanel(null);
        return;
      }
      finish(true);
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
    };
  }, [finish]);

  /** @returns Nothing. */
  const close = () => {
    setPanel(null);
    if (editorFocused.current) requestAnimationFrame(focusPageTextDraft);
    else trigger.current?.focus({ preventScroll: true });
  };

  /** @param format The style toggle. @returns Nothing. */
  const toggle = (format: FormatToggle) => setStyle({ [format]: style[format] !== true });

  if (!anchor) return null;
  const above = anchor.top >= 54;
  const left = Math.max(8, anchor.left);
  const top = above ? anchor.top - 10 : anchor.bottom + 10;
  return createPortal(
    <div
      ref={controls}
      data-annotation=""
      data-text-style-controls=""
      className="fixed z-30 max-lg:inset-x-0 max-lg:pb-[env(safe-area-inset-bottom)]"
      style={
        wide
          ? {
              left,
              top,
              transform: `translateX(min(0px, calc(100vw - ${left + 8}px - 100%))) translateY(${above ? "-100%" : "0"})`,
            }
          : { bottom: anchor.dock }
      }
      onKeyDown={(event) => {
        if (event.key !== "Escape" || (!wide && panel)) return;
        event.preventDefault();
        event.stopPropagation();
        if (panel) close();
        else finish(false);
      }}
    >
      <FormatBar
        style={style}
        panel={panel}
        onToggle={toggle}
        onSize={(fontSize) => setStyle({ fontSize })}
        onPanel={(next, button) => {
          if (panel === next) {
            close();
            return;
          }
          trigger.current = button;
          editorFocused.current = !!editor.getRootElement()?.contains(document.activeElement);
          setPanel(next);
        }}
      />
      {mountedPanel && (
        <TextStyleMenu
          panel={mountedPanel}
          trigger={trigger}
          closing={!panel}
          pageId={pageId}
          hasDraft
          pageText
          selectionText={selectionText}
          blockText={blockText}
          style={style}
          pageColors={pageColors}
          wide={wide}
          onChange={setStyle}
          onDismiss={close}
        />
      )}
    </div>,
    document.body,
  );
}
