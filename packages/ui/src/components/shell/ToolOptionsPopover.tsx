import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { toolPopoverLeft } from "./phone-surface";

interface ToolOptionsPopoverProps {
  readonly anchorId: string;
  readonly label: string;
  readonly children: ReactNode;
  readonly suspendDismiss?: () => boolean;
  onDismiss(restoreFocus?: boolean): void;
}

/**
 * Positions a transient tool dialog above its dock key and dismisses it when interaction leaves.
 * @param props The anchor, accessible label, dismissal controls and dialog contents.
 * @returns The anchored dialog.
 */
export function ToolOptionsPopover({ anchorId, label, children, suspendDismiss, onDismiss }: ToolOptionsPopoverProps) {
  const popup = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const node = popup.current;
    const anchor = document.getElementById(anchorId);
    if (!node || !anchor) return;

    /** Aligns the popover and its arrow while keeping the panel within the viewport. @returns Nothing. */
    function position() {
      if (!anchor || !node) return;
      const anchorLeft = anchor.parentElement?.getBoundingClientRect().left ?? anchor.getBoundingClientRect().left;
      const center = anchorLeft + anchor.offsetWidth / 2;
      const width = node.offsetWidth;
      const inset = parseFloat(getComputedStyle(node).paddingLeft);
      const left = toolPopoverLeft(center, width, document.documentElement.clientWidth, inset);
      node.style.left = `${left - anchorLeft}px`;
      node.style.setProperty("--tool-pointer", `${center - left}px`);
    }
    position();
    const observer = new ResizeObserver(position);
    observer.observe(document.documentElement);
    observer.observe(node);

    const first = node.querySelector<HTMLElement>(
      'select, button:not([tabindex="-1"]), input:not([type="hidden"]):not(.hidden)',
    );
    (first ?? node).focus({ preventScroll: true });
    return () => observer.disconnect();
  }, [anchorId]);

  useEffect(() => {
    /** @param event The pointer or focus event. @returns Nothing. */
    function outside(event: Event) {
      if (suspendDismiss?.()) return;
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (popup.current?.contains(target) || document.getElementById(anchorId)?.contains(target)) return;
      onDismiss(false);
    }

    /** @param event The scroll event. @returns Nothing. */
    function scroll(event: Event) {
      if (suspendDismiss?.()) return;
      if (event.target instanceof Node && popup.current?.contains(event.target)) return;
      onDismiss(false);
    }

    /** @param event The keyboard event. @returns Nothing. */
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (suspendDismiss?.()) {
        // Let the native signature dialog cancel without dispatching the editor's Escape shortcut.
        if (event.target instanceof Element && event.target.closest("dialog[open]")) event.stopImmediatePropagation();
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      onDismiss(true);
    }

    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("focusin", outside, true);
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("keydown", escape, true);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("focusin", outside, true);
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("keydown", escape, true);
    };
  }, [anchorId, onDismiss, suspendDismiss]);

  return (
    <div
      ref={popup}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      className="absolute bottom-full z-10 mb-3 w-61 max-w-[calc(100vw---spacing(4))] rounded-md bg-raised p-2 text-ink shadow-3 ring-1 ring-line after:pointer-events-none after:absolute after:-bottom-1.5 after:left-(--tool-pointer) after:size-3 after:-translate-x-1/2 after:rotate-45 after:rounded-xs after:bg-raised"
    >
      <div className="relative z-1 grid max-h-[60dvh] gap-1 overflow-y-auto overscroll-contain p-1">{children}</div>
    </div>
  );
}
