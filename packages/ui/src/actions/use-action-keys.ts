import { createContext, useContext, useLayoutEffect, type RefObject } from "react";
import { useShortcuts } from "../hooks/use-shortcut";
import { useViewSearch } from "../routing/router";
import { useActions } from "./use-actions";
import type { Action } from "./action";
import type { Keys } from "./keys";

/**
 * @param action Action matched by the event.
 * @param keys Matching key combinations.
 * @param event Keyboard event to handle.
 * @returns Whether the browser default was reserved.
 */
export function runActionKey(action: Action, keys: Keys, event: KeyboardEvent): boolean {
  void keys;
  if (action.enabled) action.run();
  else if (!action.reserve) return false;
  event.preventDefault();
  return true;
}

/** Organize interactions temporarily take ownership of Escape. */
export const OrganizeKeys = createContext<RefObject<{ blocked: boolean; dismiss?: () => void }> | null>(null);

/**
 * @param blocked Whether a local organize interaction owns the keyboard.
 * @param dismiss Dismiss an open organize menu.
 * @returns Nothing.
 */
export function useOrganizeKeys(blocked: boolean, dismiss?: () => void) {
  const scopeRef = useContext(OrganizeKeys);
  useLayoutEffect(() => {
    if (!scopeRef) return;
    scopeRef.current = { blocked, dismiss };
    return () => {
      scopeRef.current = { blocked: false };
    };
  }, [scopeRef, blocked, dismiss]);
}

/**
 * @param options Keyboard availability for the visible editor surfaces.
 * @returns Nothing.
 */
export function useActionKeys(options: { modalOpen: boolean; narrow: boolean; dragging: boolean; hasTabs: boolean }) {
  const list = useActions();
  const { mode, panel } = useViewSearch();
  const scopeRef = useContext(OrganizeKeys);
  const { narrow, dragging, hasTabs } = options;
  useShortcuts(
    list.flatMap((action) => {
      if (!action.keys) return [];
      if (action.when === "organize" && panel) return [];
      if ((action.when === "read" || action.when === "editable") && (dragging || (narrow ? !!panel : mode !== "read")))
        return [];
      if (action.id === "toggle-pages" && (narrow || !hasTabs)) return [];
      if (!action.enabled && !action.reserve) return [];
      return [action.keys, ...(action.aliases ?? [])].map(
        (keys) =>
          [
            keys,
            () => {
              if (action.when === "organize" && scopeRef?.current.blocked) {
                if (action.id !== "escape-organize" || !scopeRef.current.dismiss) return false;
                scopeRef.current.dismiss();
              } else if (!action.enabled && !action.reserve) return false;
              else if (action.enabled) action.run();
              return true;
            },
          ] as const,
      );
    }),
    !options.modalOpen && (narrow || hasTabs),
  );
}
