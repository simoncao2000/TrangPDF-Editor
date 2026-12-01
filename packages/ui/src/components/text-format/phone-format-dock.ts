/**
 * Keeps the strip at the keyboard's last top edge while the replacement panel opens.
 * @param keyboardInset The current visual viewport bottom inset.
 * @param panelHeight The measured replacement height, or null with no panel.
 * @param inputFocused Whether a panel input is using the keyboard.
 * @returns The CSS bottom inset of the strip and its optional panel.
 */
export function phoneFormatDock(keyboardInset: number, panelHeight: number | null, inputFocused: boolean): number {
  if (panelHeight === null || inputFocused) return keyboardInset;
  return Math.max(0, keyboardInset - panelHeight);
}

/**
 * Determines whether a page text editor shows its keyboard toolbar.
 * @param wide Whether the desktop editor layout is active.
 * @param anchored Whether the editable line has a measured anchor.
 * @returns Whether to render the phone format strip.
 */
export function showPhoneFormatStrip(wide: boolean, anchored: boolean): boolean {
  return !wide && anchored;
}

/**
 * @param coarse Whether the primary pointer is coarse.
 * @param selectedParagraph The selected paragraph while Edit text is active and no line draft is open.
 * @returns Whether to show the phone paragraph strip.
 */
export function showPhoneParagraphStrip(coarse: boolean, selectedParagraph: string | null): boolean {
  return coarse && selectedParagraph !== null;
}
