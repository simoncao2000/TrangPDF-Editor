import { useActions } from "../../actions/use-actions";
import { label as keyLabel } from "../../actions/keys";
import { Plus, SlidersHorizontal } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useReducer, useRef, useState } from "react";
import { activePhoneRecent, nextPhoneRecent, PHONE_FIXED, PHONE_MORE, phoneSlotId } from "../../editor/phone-slots";
import { TOOL_INFO, type PaletteSlot } from "../../editor/tool-catalog";
import { isDrawingTool, SHAPE_TOOLS, useAnnotationUi, type Tool } from "../../state/annotation-store";
import { useOpenPanel, useViewMode } from "../../routing/hooks";
import { useSignatures } from "../../state/signature-store";
import { SelectedProperties, ToolProperties } from "../inspector/PropertiesPanel";
import { Sheet } from "../primitives/Sheet";
import { useSignatureDrag } from "../signatures/signature-pages";
import { useHasTextDraft } from "../text-format/use-text-style";
import { colorHex } from "../text-format/text-runs";
import { groupKeyPlan, phoneChromeHeight, PHONE_SURFACE_INITIAL, phoneSurfaceReducer } from "./phone-surface";
import { MarkupPopover } from "./MarkupPopover";
import { PhoneToolMenu } from "./PhoneToolMenu";
import { ToolOptionsPopover } from "./ToolOptionsPopover";

/** @returns Whether the signature pad or a signature drag owns the interaction. */
function signatureInUse() {
  return useSignatures.getState().drawing || useSignatureDrag.getState().dragging;
}

const KEY_STYLE = [
  "relative grid size-[46px] shrink-0 touch-manipulation place-items-center",
  "transition-transform duration-(--duration-press) ease-out motion-safe:active:scale-94",
].join(" ");
const BAR_STYLE = [
  "absolute bottom-[max(--spacing(3),env(safe-area-inset-bottom))] left-1/2 z-6 flex -translate-x-1/2 items-center gap-0.5",
  "rounded-[18px] bg-raised p-[5px] ring-1 ring-ink/9",
  "shadow-[0_10px_28px_-10px_rgb(var(--shadow-rgb)/38%),0_2px_6px_-2px_rgb(var(--shadow-rgb)/18%)]",
].join(" ");
const RECENT_STYLE = [
  "transition-[opacity,transform] duration-(--duration-enter) ease-out starting:opacity-0",
  "motion-safe:starting:transform-[scale(.9)] motion-reduce:transition-opacity",
].join(" ");
const GROUP_TICK = [
  "after:absolute after:right-[7px] after:bottom-2 after:border-[3px] after:border-transparent",
  "after:border-r-current after:border-b-current after:opacity-55 after:content-['']",
].join(" ");
/**
 * Keeps the recent tool across Read and Organize.
 * @returns The fixed tool dock in Read mode.
 */
export function PhoneTools() {
  const actions = useActions();
  const { mode } = useViewMode();
  const [recent, setRecent] = useState<PaletteSlot | null>(null);
  const editable = actions.find((action) => action.id === "tool-select")?.enabled ?? false;

  /**
   * Activates a tool and brings the page back into view.
   * @param next The tool to activate.
   * @returns Nothing.
   */
  function pick(next: Tool) {
    actions.find((action) => action.id === `tool-${next}`)?.run();
  }

  if (mode === "organize") return null;
  return <PhoneToolBar editable={editable} recent={recent} onPick={pick} onRecent={setRecent} />;
}

interface PhoneToolBarProps {
  readonly editable: boolean;
  readonly recent: PaletteSlot | null;
  onPick(tool: Tool): void;
  onRecent(slot: PaletteSlot | null): void;
}

/**
 * Shows the dock and its anchored tool options.
 * @param props Tool availability and selection callbacks.
 * @returns The phone tool dock.
 */
function PhoneToolBar({ editable, recent, onPick, onRecent }: PhoneToolBarProps) {
  const tool = useAnnotationUi((state) => state.tool);
  const selected = useAnnotationUi((state) => state.selected);
  const lastMarkup = useAnnotationUi((state) => state.lastMarkup);
  const lastShape = useAnnotationUi((state) => state.lastShape);
  const [phoneSurface, dispatchSurface] = useReducer(phoneSurfaceReducer, PHONE_SURFACE_INITIAL);
  const { panel, openPanel, closePanel } = useOpenPanel();
  const hasDraft = useHasTextDraft();
  const open = hasDraft ? null : panel === "tools" ? "more" : panel ? null : phoneSurface.menuId;
  const isOptionsOpen = open?.startsWith("options-");
  const selectionSheetOpen = open === "options-select" && selected !== null;
  const recentSlot = activePhoneRecent(tool, recent);
  const markupStyle = useAnnotationUi((state) => state.styles[state.lastMarkup]);
  const [previousDraft, setPreviousDraft] = useState(hasDraft);
  if (hasDraft !== previousDraft) {
    setPreviousDraft(hasDraft);
    if (hasDraft) dispatchSurface({ type: "draft-started" });
  }

  const toolbarId = useId();

  /**
   * Dismisses the column and restores focus to its trigger.
   * @param restoreFocus Whether to return focus to the dock key.
   * @returns Nothing.
   */
  const closeMenu = useCallback(
    (restoreFocus = true) => {
      dispatchSurface({ type: "close-menu" });
      if (panel === "tools") closePanel();
      if (restoreFocus) {
        document.getElementById(`${toolbarId}-${open?.replace(/^options-/, "")}`)?.focus({ preventScroll: true });
      }
    },
    [closePanel, open, panel, toolbarId],
  );

  /**
   * Captures Escape before the editor's global tool shortcuts handle it.
   * @returns The listener cleanup while a menu is open.
   */
  function bindEscape() {
    if (!open || open === "Markup" || (isOptionsOpen && !selectionSheetOpen)) return;

    /**
     * Dismisses the menu on Escape.
     * @param event The window keyboard event.
     * @returns Nothing.
     */
    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      closeMenu();
    }

    window.addEventListener("keydown", dismissOnEscape, true);
    return () => window.removeEventListener("keydown", dismissOnEscape, true);
  }

  useEffect(bindEscape, [open, isOptionsOpen, selectionSheetOpen, closeMenu]);

  const barRef = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | null>(null);

  useLayoutEffect(() => {
    const bar = barRef.current;
    const host = bar?.parentElement;
    if (!bar || !host) return;
    /** Publishes layout bounds independently of entry transforms. @returns Nothing. */
    function measure() {
      if (!bar || !host) return;
      const barTop = hasDraft ? host.clientHeight : bar.offsetTop;
      const height = phoneChromeHeight(host.clientHeight, barTop);
      host.style.setProperty("--phone-chrome-bottom", `${height}px`);
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    observer.observe(bar);
    return () => {
      observer.disconnect();
      host.style.removeProperty("--phone-chrome-bottom");
    };
  }, [hasDraft]);

  useEffect(() => {
    /** @param y Pointer position in viewport pixels. @returns Whether it overlaps the dock vertically. */
    function inBand(y: number) {
      const bar = barRef.current?.getBoundingClientRect();
      return !!bar && y >= bar.top && y <= bar.bottom;
    }
    /** @param event Page pointer details. @returns Nothing. */
    function start(event: Event) {
      const point = (event as CustomEvent<PointerEvent>).detail;
      pointer.current = point?.pointerId ?? null;
      dispatchSurface({ type: "page-gesture", inBand: !!point && inBand(point.clientY) });
    }
    /** @param event Moving pointer. @returns Nothing. */
    function move(event: PointerEvent) {
      if (event.pointerId === pointer.current) dispatchSurface({ type: "gesture-band", inBand: inBand(event.clientY) });
    }
    /** @param event Released pointer. @returns Nothing. */
    function end(event: PointerEvent) {
      if (event.pointerId !== pointer.current) return;
      pointer.current = null;
      dispatchSurface({ type: "gesture-end" });
    }
    window.addEventListener("phone-page-gesture", start);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", end, true);
    window.addEventListener("pointercancel", end, true);
    return () => {
      window.removeEventListener("phone-page-gesture", start);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", end, true);
      window.removeEventListener("pointercancel", end, true);
    };
  }, []);

  /**
   * Opens or toggles the menu attached to a tool key.
   * @param id The menu's identity.
   * @returns Nothing.
   */
  function toggleMenu(id: string) {
    if (open === id) {
      closeMenu();
      return;
    }
    if (id === "more") {
      dispatchSurface({ type: "open-menu", id });
      openPanel("tools");
    } else {
      dispatchSurface({ type: "open-menu", id });
      if (panel === "tools") closePanel();
    }
  }

  /**
   * Resolves a slot to the tool it currently represents.
   * @param slot A single tool or a remembered group.
   * @returns The represented tool.
   */
  function representedTool(slot: PaletteSlot): Tool {
    if (slot.kind === "tool") return slot.tool;
    return slot.name === "Markup" ? lastMarkup : lastShape;
  }

  /**
   * Picks the corresponding catalog slot from the More column.
   * @param index The menu row index.
   * @returns Nothing.
   */
  function pickMore(index: number) {
    const slot = PHONE_MORE[index];
    if (!slot) return;
    onRecent(nextPhoneRecent(recent, slot));
    dispatchSurface({ type: "pick-tool" });
    onPick(representedTool(slot));
    if (panel === "tools") closePanel();
  }

  /**
   * Renders a tool key and its group column, when applicable.
   * @param slot The slot to render.
   * @param isRecent Whether it occupies the recent position.
   * @returns The key and optional menu.
   */
  function renderSlot(slot: PaletteSlot, isRecent = false) {
    const id = phoneSlotId(slot);
    const represented = representedTool(slot);
    const { icon: Icon, keys, label } = TOOL_INFO[represented];
    const group = slot.kind === "group" ? slot : null;
    const pressed = group ? group.tools.includes(tool) : represented === tool;
    const markup = group?.name === "Markup";
    const selectedOptions = represented === "select" && selected;
    const toolOptions = !markup && represented !== "textBox" && isDrawingTool(represented);
    const optionsId = `options-${id}`;
    const showOptions = pressed && open === optionsId;
    const name = group ? `${group.name}: ${label}` : label;
    return (
      <div key={id} className={isRecent ? `relative ${RECENT_STYLE}` : "relative"}>
        <button
          type="button"
          id={`${toolbarId}-${id}`}
          aria-label={`${name}${isRecent ? " (last used)" : keys ? ` (${keyLabel(keys)})` : ""}`}
          aria-pressed={pressed}
          aria-haspopup={
            group && !markup && open === id
              ? "menu"
              : markup || selectedOptions || (pressed && toolOptions)
                ? "dialog"
                : group
                  ? "menu"
                  : undefined
          }
          aria-description={selectedOptions ? "Open annotation properties" : undefined}
          aria-expanded={group || toolOptions || selectedOptions ? open === id || showOptions : undefined}
          disabled={!editable}
          onClick={() => {
            if (pressed && (toolOptions || selectedOptions)) {
              toggleMenu(optionsId);
            } else if (group) {
              const plan = groupKeyPlan(pressed, open === id, !markup);
              if (plan.pick) onPick(represented);
              if (plan.openMenu) toggleMenu(id);
              else if (open) closeMenu();
            } else {
              dispatchSurface({ type: "pick-tool" });
              onPick(represented);
              if (open) closeMenu();
            }
          }}
          className={`${KEY_STYLE} rounded-[13px] ${pressed ? "bg-action text-on-action" : ""} ${group ? GROUP_TICK : ""}`}
        >
          <Icon className="size-[22px]" aria-hidden="true" />
          {selectedOptions && (
            <SlidersHorizontal
              aria-hidden="true"
              className="absolute right-0.5 bottom-0.5 size-4 rounded-pill bg-action p-0.5"
            />
          )}
          {markup && pressed && (
            <span
              aria-hidden="true"
              className="absolute bottom-1 left-1/2 h-1 w-4 -translate-x-1/2 rounded-pill"
              style={{ backgroundColor: colorHex(markupStyle.color) }}
            />
          )}
        </button>
        {markup && open === id && (
          <MarkupPopover anchorId={`${toolbarId}-${id}`} tool={lastMarkup} onPick={onPick} onDismiss={closeMenu} />
        )}
        {showOptions && selectedOptions && (
          <Sheet title="Properties" closeLabel="Close properties" onDismiss={closeMenu}>
            <SelectedProperties key={selectedOptions.id} selected={selectedOptions} hideHeading={false} phone />
          </Sheet>
        )}
        {showOptions && toolOptions && (
          <ToolOptionsPopover
            anchorId={`${toolbarId}-${id}`}
            label={represented === "sign" || represented === "image" ? `${label} options` : `${label} style`}
            onDismiss={closeMenu}
            suspendDismiss={represented === "sign" ? signatureInUse : undefined}
          >
            {group && (
              <select
                aria-label="Shape tool"
                className="min-h-11 rounded-xs bg-surface px-2 font-semibold"
                value={represented}
                onChange={(event) => {
                  const next = SHAPE_TOOLS.find((shape) => shape === event.currentTarget.value);
                  if (!next) return;
                  onPick(next);
                  closeMenu();
                }}
              >
                {SHAPE_TOOLS.map((shape) => (
                  <option key={shape} value={shape}>
                    {TOOL_INFO[shape].label}
                  </option>
                ))}
              </select>
            )}
            <ToolProperties tool={represented} hideHeading phone />
          </ToolOptionsPopover>
        )}
        {group && !markup && open === id && (
          <PhoneToolMenu
            label={group.name}
            open={open === id}
            alignStart
            rows={group.tools.map((member) => TOOL_INFO[member])}
            checked={tool}
            onPick={(index) => {
              const member = group.tools[index];
              if (!member) return;
              dispatchSurface({ type: "pick-tool" });
              onPick(member);
              if (panel === "tools") closePanel();
            }}
          />
        )}
      </div>
    );
  }

  const fade = "motion-safe:transition-opacity duration-(--duration-exit)";
  const visibility = phoneSurface.seeThrough ? "pointer-events-none opacity-20" : "";
  const moreOpen = open === "more";
  return (
    <>
      {open && open !== "Markup" && !isOptionsOpen && (
        <div aria-hidden="true" onClick={() => closeMenu()} className="absolute inset-0 z-5 bg-canvas/55" />
      )}
      <div
        ref={barRef}
        role="toolbar"
        aria-label="Tools"
        inert={hasDraft}
        className={`${BAR_STYLE} ${fade} ${visibility} ${hasDraft ? "pointer-events-none invisible opacity-0" : ""}`}
      >
        {PHONE_FIXED.map((slot) => renderSlot(slot))}
        <span aria-hidden="true" className="mx-[3px] h-[26px] w-px shrink-0 bg-divider" />
        {recentSlot && renderSlot(recentSlot, true)}
        <button
          type="button"
          id={`${toolbarId}-more`}
          aria-label={moreOpen ? "Close tools" : "More tools"}
          aria-haspopup="menu"
          aria-expanded={moreOpen}
          disabled={!editable}
          onClick={() => toggleMenu("more")}
          className={`${KEY_STYLE} ms-0.5 rounded-full ${moreOpen ? "bg-action text-on-action" : "bg-pressed"}`}
        >
          <Plus
            aria-hidden="true"
            className={`size-[22px] transition-transform duration-(--duration-enter) ease-out motion-reduce:transition-none ${moreOpen ? "rotate-135" : ""}`}
          />
        </button>
        {moreOpen && (
          <PhoneToolMenu
            label="More tools"
            open={moreOpen}
            rows={PHONE_MORE.map((slot) => {
              const info = TOOL_INFO[representedTool(slot)];
              return slot.kind === "group" ? { ...info, label: slot.name } : info;
            })}
            checked={tool}
            onPick={pickMore}
          />
        )}
      </div>
    </>
  );
}
