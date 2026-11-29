/** A key and its required modifiers. */
export interface Keys {
  key: string;
  mod?: boolean;
  shift?: boolean;
  alt?: boolean;
}

/**
 * @param combo A key preceded by optional Mod, Shift and Alt modifiers, such as Mod+Shift+Z.
 * @returns The combination shared by the binder and its label.
 */
export function parse(combo: string): Keys {
  const parts = combo.split("+");
  const key = parts.pop();
  const modifiers = parts.map((part) => part.toLowerCase());
  if (!key || modifiers.some((part) => !["mod", "shift", "alt"].includes(part))) throw new Error("Invalid shortcut");
  return { key, mod: modifiers.includes("mod"), shift: modifiers.includes("shift"), alt: modifiers.includes("alt") };
}

/**
 * @param event The keyboard event.
 * @param keys The required combination.
 * @returns Whether every modifier and the key match.
 */
export function matches(
  event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">,
  keys: Keys,
): boolean {
  return (
    event.key.toLowerCase() === keys.key.toLowerCase() &&
    (event.ctrlKey || event.metaKey) === !!keys.mod &&
    event.shiftKey === !!keys.shift &&
    event.altKey === !!keys.alt
  );
}

/**
 * @param keys The combination to display.
 * @param mac Whether to use Apple modifier symbols.
 * @returns The primary shortcut for display.
 */
export function label(keys?: Keys, mac = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? "")) {
  if (!keys) return undefined;
  const parts = [
    keys.mod && (mac ? "⌘" : "Ctrl"),
    keys.alt && (mac ? "⌥" : "Alt"),
    keys.shift && (mac ? "⇧" : "Shift"),
    keys.key.length === 1 ? keys.key.toUpperCase() : keys.key,
  ];
  return parts.filter(Boolean).join(mac ? "" : "+");
}
