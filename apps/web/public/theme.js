/** @returns Nothing. Applies the editor's saved appearance or follows the operating system. */
function applySavedTheme() {
  try {
    const theme = localStorage.getItem("trangpdf-theme");
    if (theme === "dark" || theme === "light") document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
  } catch {
    // Storage can be disabled. CSS follows the system preference.
  }
}
/** @returns Nothing. Updates browser chrome to match the page appearance. */
function updateThemeColor() {
  const theme = document.documentElement.dataset.theme;
  for (const meta of document.querySelectorAll("meta[data-theme-color]")) {
    const color = meta.dataset.themeColor;
    meta.media = theme ? (theme === color ? "all" : "not all") : `(prefers-color-scheme: ${color})`;
  }
}
applySavedTheme();
updateThemeColor();
new MutationObserver(updateThemeColor).observe(document.documentElement, { attributeFilter: ["data-theme"] });
window.addEventListener("pageshow", applySavedTheme);
window.addEventListener("storage", applySavedTheme);
