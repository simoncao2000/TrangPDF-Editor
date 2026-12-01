import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { ColourPicker, InkSwatches, Swatches } from "./ColourPicker";

interface PhoneColourPanelProps {
  readonly color: string | null;
  readonly pageColors: readonly string[];
  onChange(color: string): void;
}

/**
 * Shows page and ink palettes with custom colours on demand.
 * @param props Selected colour, page colours and the change handler.
 * @returns The keyboard-height colour panel content.
 */
export function PhoneColourPanel({ color, pageColors, onChange }: PhoneColourPanelProps) {
  const [custom, setCustom] = useState(false);
  return (
    <div className="grid max-h-full gap-2 overflow-y-auto overscroll-contain p-3">
      {pageColors.length > 0 && (
        <Swatches
          title="On this page"
          items={pageColors.map((value) => [value.toUpperCase(), value])}
          color={color}
          onChange={onChange}
        />
      )}
      <InkSwatches color={color} onChange={onChange} />
      <details className="group border-t border-divider" onToggle={(event) => setCustom(event.currentTarget.open)}>
        <summary className="flex min-h-11 cursor-pointer items-center justify-between text-sm [&::-webkit-details-marker]:hidden">
          More colours
          <ChevronDown aria-hidden="true" className="size-4 text-muted group-open:rotate-180" />
        </summary>
        {custom && <ColourPicker color={color} pageColors={[]} onChange={onChange} customOnly />}
      </details>
    </div>
  );
}
