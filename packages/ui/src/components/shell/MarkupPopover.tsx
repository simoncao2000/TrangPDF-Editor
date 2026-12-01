import { TOOL_INFO } from "../../editor/tool-catalog";
import { MARKUP_TOOLS, SWATCHES, useAnnotationUi, type MarkupTool } from "../../state/annotation-store";
import { colorHex } from "../text-format/text-runs";

import { ToolOptionsPopover } from "./ToolOptionsPopover";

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
  const style = useAnnotationUi((state) => state.styles[tool]);
  const setStyle = useAnnotationUi((state) => state.setStyle);
  const opacity = Math.round(style.opacity * 100);
  const color = colorHex(style.color);

  return (
    <ToolOptionsPopover anchorId={anchorId} label={`${TOOL_INFO[tool].label} style`} onDismiss={onDismiss}>
      <select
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
    </ToolOptionsPopover>
  );
}
