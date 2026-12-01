import type { ThemePreference } from "../../../../packages/ui/src/state/theme-store";

const storageKey = "trangpdf-theme";
const labels = { system: "Match system", light: "Light", dark: "Dark" };

/**
 * Advances through the theme options and saves the next choice using the editor's storage convention.
 * @param root The page root, already initialized from the saved choice.
 * @param environment The window that provides local storage.
 * @returns Nothing.
 */
export function advanceTheme(
  root: Pick<HTMLElement, "dataset">,
  environment: { localStorage: Pick<Storage, "removeItem" | "setItem"> },
): void {
  const current = root.dataset.theme;
  const next = current === "light" ? "dark" : current === "dark" ? undefined : "light";
  if (next) root.dataset.theme = next;
  else delete root.dataset.theme;

  try {
    if (next) environment.localStorage.setItem(storageKey, next);
    else environment.localStorage.removeItem(storageKey);
  } catch {
    // Storage may be blocked, but the choice still applies to the current page.
  }
}

/**
 * Shows the current appearance and wires the button to cycle through the editor's theme options.
 * @returns Nothing.
 */
export function startThemeToggle(): void {
  const root = document.documentElement;
  const button = document.querySelector<HTMLButtonElement>("[data-theme-toggle]");
  if (!button) return;
  const icons = button.querySelectorAll<SVGGElement>("[data-theme-icon]");

  /** @returns Nothing. Keeps the accessible label and icon in sync with the page. */
  function updateButton(): void {
    const theme = root.dataset.theme;
    const preference: ThemePreference = theme === "light" || theme === "dark" ? theme : "system";
    button?.setAttribute("aria-label", `Theme: ${labels[preference]}`);
    for (const icon of icons) {
      icon.style.display = icon.dataset.themeIcon === preference ? "" : "none";
    }
  }

  updateButton();
  new MutationObserver(updateButton).observe(root, { attributeFilter: ["data-theme"] });
  button.addEventListener("click", () => advanceTheme(root, window));
  button.hidden = false;
}
