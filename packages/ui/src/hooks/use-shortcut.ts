import { matches, parse, type Keys } from "../actions/keys";
import { useEffect, useRef } from "react";

/**
 * True when the user is typing, so single-key shortcuts must not fire.
 * @param target The event target.
 * @returns Whether it is an editable field.
 */
export function isTyping(target: EventTarget | null): boolean {
  return (
    !!target &&
    typeof target === "object" &&
    "tagName" in target &&
    (("isContentEditable" in target && target.isContentEditable === true) ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(String(target.tagName)))
  );
}

/**
 * @param event Keyboard event to classify.
 * @param shortcut Shortcut being considered.
 * @returns Whether the shortcut may run while an editable field is focused.
 */
export function allowsEditableShortcut(event: KeyboardEvent): boolean {
  if (!isTyping(event.target)) return true;
  const nativeCombos = ["Mod+Z", "Mod+Shift+Z", "Mod+Y", "Mod+A", "Mod+C", "Mod+V", "Mod+X"];
  const nativeKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Delete", "Backspace", "Escape"];
  return (
    !nativeCombos.some((combo) => matches(event, parse(combo))) &&
    !nativeKeys.includes(event.key) &&
    (event.metaKey || event.ctrlKey)
  );
}

/**
 * Binds keyboard shortcuts on the window. Editable fields keep their own keyboard handling.
 * @param bindings Each shortcut with its action; the browser default is prevented when one runs.
 * @param enabled Turn off while a modal is open.
 * @returns Nothing.
 */
export function useShortcuts(bindings: readonly (readonly [Keys, () => void | boolean])[], enabled = true): void {
  const latest = useRef(bindings);
  useEffect(() => {
    latest.current = bindings;
  });

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      for (const [shortcut, action] of latest.current) {
        if (!matches(event, shortcut)) continue;
        if (!allowsEditableShortcut(event)) return;
        if (action() !== false) event.preventDefault();
        return;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
}
