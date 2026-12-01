import { Check, ChevronDown, List, Minus, Plus } from "lucide-react";
import type { FormatPanel } from "./FormatBar";
import { colorHex, displayFont, type RunStyle } from "./text-runs";
import { displayTextSize, stepTextSize, type TextStyle } from "./use-text-style";

interface PhoneFormatStripProps {
  readonly style: TextStyle;
  readonly panel: FormatPanel | null;
  onPanel(panel: FormatPanel): void;
  onChange(patch: Partial<RunStyle>): void;
  onDone(): void;
  readonly paragraphOpen?: boolean;
  onParagraph?(): void;
}

const BUTTON =
  "grid size-11 shrink-0 touch-manipulation place-items-center rounded-md " +
  "active:bg-hover aria-pressed:bg-pressed aria-expanded:bg-pressed disabled:text-disabled";

/**
 * Shows the line formatting controls above the keyboard or replacement panel.
 * @param props Active formatting and actions for the edited text.
 * @returns The phone formatting toolbar.
 */
export function PhoneFormatStrip({
  style,
  panel,
  onPanel,
  onChange,
  onDone,
  paragraphOpen,
  onParagraph,
}: PhoneFormatStripProps) {
  const font = displayFont(style);
  const size = style.fontSize === null ? null : displayTextSize(style.fontSize);
  return (
    <div
      role="toolbar"
      aria-label="Text formatting"
      onMouseDown={(event) => event.preventDefault()}
      className={`flex min-h-12 items-center overflow-x-auto border-y border-divider bg-toolbar text-sm text-ink ${
        onParagraph ? "" : "px-1"
      }`}
    >
      <button
        type="button"
        aria-label={`Font: ${font?.name ?? "Mixed"}`}
        aria-haspopup="dialog"
        aria-expanded={panel === "font"}
        onClick={() => onPanel("font")}
        className="flex h-11 min-w-11 flex-1 items-center gap-0.5 rounded-md px-1 text-left aria-expanded:bg-pressed"
      >
        <span className="min-w-0 flex-1 truncate" style={{ fontFamily: font?.css }}>
          {font?.name ?? "Mixed"}
        </span>
        <ChevronDown aria-hidden="true" className="size-3 shrink-0 text-muted" />
      </button>
      <div role="group" aria-label="Font size" className="flex shrink-0 items-center">
        <button
          type="button"
          className={BUTTON}
          aria-label="Decrease font size"
          disabled={size === 6}
          onClick={() => onChange({ fontSize: stepTextSize(style.fontSize, -1) })}
        >
          <Minus aria-hidden="true" className="size-4" />
        </button>
        <output
          aria-label={size === null ? "Mixed sizes" : `Font size ${size} points`}
          className={`grid h-11 place-items-center text-xs font-semibold tabular-nums ${
            onParagraph && size !== null ? "w-7" : "w-9"
          }`}
        >
          {size ?? "Mixed"}
        </output>
        <button
          type="button"
          className={BUTTON}
          aria-label="Increase font size"
          disabled={size === 96}
          onClick={() => onChange({ fontSize: stepTextSize(style.fontSize, 1) })}
        >
          <Plus aria-hidden="true" className="size-4" />
        </button>
      </div>
      <button
        type="button"
        aria-label="Bold"
        aria-pressed={style.bold ?? "mixed"}
        onClick={() => onChange({ bold: style.bold !== true })}
        className={`${BUTTON} font-bold`}
      >
        B
      </button>
      <button
        type="button"
        aria-label="Italic"
        aria-pressed={style.italic ?? "mixed"}
        onClick={() => onChange({ italic: style.italic !== true })}
        className={`${BUTTON} italic`}
      >
        I
      </button>
      <button
        type="button"
        aria-label="Text colour"
        aria-haspopup="dialog"
        aria-expanded={panel === "colour"}
        onClick={() => onPanel("colour")}
        className={`${BUTTON} content-center gap-0.5 font-semibold`}
      >
        <span aria-hidden="true">A</span>
        <span
          aria-hidden="true"
          className="h-1 w-4 rounded-pill bg-divider ring-1 ring-line"
          style={{ backgroundColor: style.color ? colorHex(style.color) : undefined }}
        />
      </button>
      {onParagraph && (
        <button
          type="button"
          aria-label="Paragraph options"
          aria-haspopup="dialog"
          aria-expanded={paragraphOpen}
          onClick={onParagraph}
          className={BUTTON}
        >
          <List aria-hidden="true" className="size-5" />
        </button>
      )}
      <button type="button" aria-label="Done" onClick={onDone} className={`${BUTTON} text-signal`}>
        <Check aria-hidden="true" className="size-5" />
      </button>
    </div>
  );
}
