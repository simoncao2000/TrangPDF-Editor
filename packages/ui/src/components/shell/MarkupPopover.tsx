import { useEffect, useRef } from "react";
import { TOOL_INFO } from "../../editor/tool-catalog";
import { MARKUP_TOOLS, SWATCHES, useAnnotationUi, type MarkupTool } from "../../state/annotation-store";
import { colorHex } from "../text-format/text-runs";

interface MarkupPopoverProps {
  readonly anchorId: string;
  readonly tool: MarkupTool;
  onPick(tool: MarkupTool): void;
  onDismiss(restoreFocus?: boolean): void;
}

/**
 * Shows the defaults for the next marks, anchored to the markup key.
 * @param props The anchor, active markup tool and callbacks.
 * @returns The transient markup controls.
 */
export function MarkupPopover({ anchorId, tool, onPick, onDismiss }: MarkupPopoverProps) {
  const popup = useRef<HTMLDivElement>(null);
  const pickTool = useRef<HTMLSelectElement>(null);
  const style = useAnnotationUi((state) => state.styles[tool]);
  const setStyle = useAnnotationUi((state) => state.setStyle);
  const opacity = Math.round(style.opacity * 100);
  const color = colorHex(style.color);

  useEffect(() => {
    pickTool.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    /** @param event The pointer or focus event. @returns Nothing. */
    function outside(event: Event) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (popup.current?.contains(target) || document.getElementById(anchorId)?.contains(target)) return;
      onDismiss(false);
    }

    /** @param event The scroll event. @returns Nothing. */
    function scroll(event: Event) {
      if (event.target instanceof Node && popup.current?.contains(event.target)) return;
      onDismiss(false);
    }

    /** @param event The keyboard event. @returns Nothing. */
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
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
  }, [anchorId, onDismiss]);

  return (
    <div
      ref={popup}
      role="dialog"
      aria-label={`${TOOL_INFO[tool].label} style`}
      className="absolute bottom-full -left-6 z-10 mb-3 grid w-61 gap-1 rounded-md bg-raised p-2 text-ink shadow-3 ring-1 ring-line after:absolute after:-bottom-1.5 after:left-10 after:size-3 after:rotate-45 after:rounded-xs after:bg-raised"
    >
      <select
        ref={pickTool}
        aria-label="Markup tool"
        value={tool}
        onChange={(event) => {
          const next = MARKUP_TOOLS.find((member) => member === event.currentTarget.value);
          if (!next) return;
          onPick(next);
          onDismiss(true);
        }}
        className="min-h-11 rounded-xs bg-surface px-2 font-semibold"
      >
        {MARKUP_TOOLS.map((member) => (
          <option key={member} value={member}>
            {TOOL_INFO[member].label}
          </option>
        ))}
      </select>
      <p className="px-2 text-xs text-muted">Applies to the next marks</p>
      <div role="group" aria-label="Colour" className="grid grid-cols-5">
        {SWATCHES.map((swatch) => (
          <button
            key={swatch.name}
            type="button"
            aria-label={swatch.name}
            aria-pressed={color === colorHex(swatch.color)}
            onClick={() => {
              setStyle(tool, { color: swatch.color });
              onDismiss(true);
            }}
            className="group grid size-11 place-items-center rounded-pill"
          >
            <span
              aria-hidden="true"
              className="size-7 rounded-pill ring-1 ring-line group-aria-pressed:ring-2 group-aria-pressed:ring-signal"
              style={{ backgroundColor: colorHex(swatch.color) }}
            />
          </button>
        ))}
      </div>
      <label className="grid grid-cols-[auto_1fr] items-center gap-x-2 px-2 text-xs">
        Opacity <output className="justify-self-end tabular-nums">{opacity}%</output>
        <input
          type="range"
          aria-label="Opacity"
          min={0}
          max={100}
          value={opacity}
          onChange={(event) => setStyle(tool, { opacity: event.currentTarget.valueAsNumber / 100 })}
          className="col-span-2 h-11 w-full accent-signal"
        />
      </label>
    </div>
  );
}
