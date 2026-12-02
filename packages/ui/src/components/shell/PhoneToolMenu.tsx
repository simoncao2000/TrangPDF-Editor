import { Check, type LucideIcon } from "lucide-react";
import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { PHONE_SURFACE_MOTION } from "./phone-surface-motion";

const MENU_STYLE = [
  "absolute z-10",
  "overflow-y-auto overscroll-contain rounded-[18px] bg-raised p-2 text-ink shadow-3 ring-1 ring-ink/9",
  "[scrollbar-width:none] outline-none",
].join(" ");
const ROW_STYLE = [
  "flex min-h-11 min-w-11 w-full shrink-0 touch-manipulation items-center gap-3 rounded-[12px]",
  "px-2 text-left text-base/none font-medium hover:bg-hover active:bg-hover",
  "motion-safe:active:scale-97 transition-[scale] duration-(--duration-press)",
  "disabled:text-disabled aria-checked:bg-pressed motion-safe:animate-phone-menu-row",
].join(" ");

const ROW_ICON_STYLE = "grid size-[34px] shrink-0 place-items-center rounded-pill";
const OPTIONS_STYLE = "min-w-0 p-2 [overflow-wrap:anywhere] [&_input[type=range]]:min-w-0";

export interface PhoneMenuRow {
  readonly id: string;
  readonly label: string;
  readonly icon: LucideIcon;
  readonly checked?: boolean;
  readonly disabled?: boolean;
  readonly expanded?: boolean;
  readonly detail?: ReactNode;
}

interface PhoneToolMenuProps {
  readonly label: string;
  readonly anchorId: string;
  readonly alignEnd?: boolean;
  readonly below?: boolean;
  readonly roomy?: boolean;
  readonly rows: readonly PhoneMenuRow[];
  readonly options?: ReactNode;
  readonly restoreOnOutsideTap?: boolean;
  readonly suspendDismiss?: () => boolean;
  onDismiss(restoreFocus?: boolean): void;
  onPick(id: string): void;
}

/**
 * Shows a single anchored card for tool options, tool choices and document commands.
 * @param props The anchor, menu content and handlers.
 * @returns The phone menu card.
 */
export function PhoneToolMenu({
  label,
  anchorId,
  alignEnd,
  below,
  roomy = false,
  rows,
  options,
  restoreOnOutsideTap = false,
  suspendDismiss,
  onDismiss,
  onPick,
}: PhoneToolMenuProps) {
  const menu = useRef<HTMLDivElement>(null);
  const [focusedRow, setFocusedRow] = useState<string>();
  /** @param row A menu row. @returns Whether the row can receive focus. */
  const enabled = (row: PhoneMenuRow) => !row.disabled;
  const first = below ? rows.find(enabled) : rows.findLast(enabled);
  /** @param row A menu row. @returns Whether it remains the current tab stop. */
  const isCurrent = (row: PhoneMenuRow) => enabled(row) && row.id === focusedRow;
  const tabStop = rows.find(isCurrent)?.id ?? first?.id;
  const hasOptions = options !== undefined && options !== null;

  /**
   * Keeps the card aligned to its key and inside the viewport.
   * @returns Cleanup for resize tracking.
   */
  function positionMenu() {
    const node = menu.current;
    const anchor = document.getElementById(anchorId);
    if (!node || !anchor) return;
    /** @returns Nothing. */
    function fit() {
      if (!node || !anchor) return;
      const bounds = anchor.getBoundingClientRect();
      const desired = alignEnd ? bounds.right - node.offsetWidth : bounds.left;
      const rightLimit = document.documentElement.clientWidth - node.offsetWidth - 8;
      const offset = Math.max(8, Math.min(desired, rightLimit)) - desired;
      node.style.setProperty("--phone-menu-offset", `${offset}px`);
      if (below) {
        const viewport = window.visualViewport?.height ?? window.innerHeight;
        node.style.setProperty("--phone-menu-height", `${Math.max(160, viewport - bounds.bottom - 16)}px`);
      }
    }
    fit();
    if (!hasOptions) {
      node.querySelector<HTMLElement>("[data-phone-menu-row][tabindex='0']")?.focus({ preventScroll: true });
    }
    if (!node.contains(document.activeElement)) node.focus({ preventScroll: true });
    const observer = new ResizeObserver(fit);
    observer.observe(document.documentElement);
    observer.observe(node);
    window.visualViewport?.addEventListener("resize", fit);
    /** @returns Nothing. */
    return () => {
      observer.disconnect();
      window.visualViewport?.removeEventListener("resize", fit);
    };
  }
  useLayoutEffect(positionMenu, [alignEnd, anchorId, below, hasOptions]);

  /** @returns Cleanup for outside tap and Escape listeners. */
  function bindDismiss() {
    let pointerTarget: EventTarget | null = null;
    let clearPointer: number | undefined;
    /** @param event The mouse event that can move focus before click. @returns Nothing. */
    function trackPointer(event: MouseEvent) {
      pointerTarget = event.target;
      window.clearTimeout(clearPointer);
      /** @returns Nothing. */
      clearPointer = window.setTimeout(() => {
        pointerTarget = null;
      });
    }

    /** @param target The interaction target. @returns Whether it is outside the menu and key. */
    function isOutside(target: EventTarget | null): target is Element {
      if (suspendDismiss?.() || !(target instanceof Element)) return false;
      return !menu.current?.contains(target) && !document.getElementById(anchorId)?.contains(target);
    }

    /** @param event The completed tap or click. @returns Nothing. */
    function outside(event: MouseEvent) {
      if (!isOutside(event.target) || !event.target.isConnected) return;
      if (event.target.closest("[data-phone-menu-trigger]")) return;
      const toolKey = event.target.closest("[data-phone-tool-key]");
      if (toolKey && document.getElementById(anchorId)?.closest('[role="toolbar"]')?.contains(toolKey)) return;
      onDismiss(restoreOnOutsideTap);
    }

    /** @param event The newly focused element. @returns Nothing. */
    function focusOutside(event: FocusEvent) {
      if (!isOutside(event.target)) return;
      if (pointerTarget instanceof Node && event.target.contains(pointerTarget)) return;
      onDismiss(false);
    }

    /** @param event The keyboard event. @returns Nothing. */
    function escape(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (suspendDismiss?.()) {
        // Let the native signature dialog cancel without dispatching the editor's Escape shortcut.
        if (event.target instanceof Element && event.target.closest("dialog[open]")) event.stopImmediatePropagation();
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      onDismiss();
    }

    window.addEventListener("mousedown", trackPointer, true);
    window.addEventListener("focusin", focusOutside, true);
    window.addEventListener("click", outside);
    window.addEventListener("keydown", escape, true);
    /** @returns Nothing. */
    return () => {
      window.clearTimeout(clearPointer);
      window.removeEventListener("mousedown", trackPointer, true);
      window.removeEventListener("focusin", focusOutside, true);
      window.removeEventListener("click", outside);
      window.removeEventListener("keydown", escape, true);
    };
  }
  useLayoutEffect(bindDismiss, [anchorId, onDismiss, restoreOnOutsideTap, suspendDismiss]);

  /**
   * Moves focus between enabled rows in their visual order.
   * @param event The keyboard event from the card.
   * @returns Nothing.
   */
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const fromContainer = target === event.currentTarget;
    if (!fromContainer && !target.hasAttribute("data-phone-menu-row")) return;
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[data-phone-menu-row]:enabled"));
    if (!below) items.reverse();
    if (!items.length) return;
    const index = items.indexOf(target);
    const last = items.length - 1;
    let next: number;
    switch (event.key) {
      case "ArrowUp":
        next = fromContainer ? last : (index + last) % items.length;
        break;
      case "ArrowDown":
        next = (index + 1) % items.length;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = last;
        break;
      default:
        return;
    }
    event.preventDefault();
    items[next]?.focus();
  }

  /** @param row The command or tool. @param index Its animation order. @returns The menu row. */
  function renderRow({ id, label: name, icon: Icon, checked, disabled, expanded }: PhoneMenuRow, index: number) {
    /** @returns Nothing. */
    function pick() {
      onPick(id);
    }
    /** @returns Nothing. */
    function rememberFocus() {
      setFocusedRow(id);
    }
    const style: CSSProperties & { "--phone-menu-index": number } = { "--phone-menu-index": Math.min(index, 5) };
    const iconTone = checked ? "bg-action text-on-action" : "bg-pressed";
    return (
      <button
        key={id}
        type="button"
        data-phone-menu-row
        role={checked === undefined ? "menuitem" : "menuitemradio"}
        aria-checked={checked}
        aria-expanded={expanded}
        disabled={disabled}
        tabIndex={id === tabStop ? 0 : -1}
        onClick={pick}
        onFocus={rememberFocus}
        style={style}
        className={ROW_STYLE}
      >
        <span className={`${ROW_ICON_STYLE} ${iconTone}`}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
        {checked && <Check className="ms-auto size-5 shrink-0" aria-hidden="true" />}
      </button>
    );
  }

  /** @param row The command with optional details. @returns Details outside the actionable menu. */
  function renderDetail({ id, detail }: PhoneMenuRow) {
    return detail ? <div key={id}>{detail}</div> : null;
  }

  // The top-bar anchor creates a stacking context. Raise it above the save toast while its menu is open.
  const vertical = below ? "top-[calc(100%+8px)] [:has(>&)]:z-41" : "bottom-[calc(100%+13px)]";
  const width =
    hasOptions || roomy
      ? "w-[min(--spacing(80),calc(100vw_-_--spacing(4)))] min-w-[min(--spacing(68),calc(100vw_-_--spacing(4)))]"
      : "w-max min-w-48 max-w-[min(17rem,calc(100vw-16px))]";
  const height = below ? "max-h-(--phone-menu-height)" : "max-h-[min(62dvh,460px)]";
  const horizontal = alignEnd ? "right-0 origin-bottom-right" : "left-0 origin-bottom-left";
  return (
    <div
      ref={menu}
      role={rows.length ? (hasOptions ? "group" : undefined) : "dialog"}
      aria-label={rows.length ? (options ? `${label} tools and options` : undefined) : label}
      tabIndex={-1}
      data-phone-menu
      onKeyDown={navigate}
      className={`${MENU_STYLE} ${width} ${height} ${vertical} ${horizontal} ${PHONE_SURFACE_MOTION} translate-x-(--phone-menu-offset)`}
    >
      {hasOptions && (
        <div className={`${OPTIONS_STYLE} ${rows.length ? "mb-1 border-b border-divider" : ""}`}>{options}</div>
      )}
      {rows.length > 0 && (
        <div role="menu" aria-label={label} className={`flex gap-0.5 ${below ? "flex-col" : "flex-col-reverse"}`}>
          {rows.map(renderRow)}
        </div>
      )}
      {rows.map(renderDetail)}
    </div>
  );
}

/** @returns The page overlay that consumes the tap used to dismiss a phone menu. */
export function PhoneMenuScrim() {
  return <div aria-hidden="true" data-phone-menu-scrim className="absolute inset-0 z-5 bg-canvas/55" />;
}
