import { startFaq } from "./faq";
import { startDrop } from "./drop";
import { startMotion } from "./motion";
import { startSmoothScroll } from "./smooth-scroll";
import { startThemeToggle } from "./theme";
import { warmEditorOnIdle } from "./warm-editor";

/** @returns Nothing. Keeps picture sources in sync with explicit choices and system appearance. */
function updatePictures() {
  const theme = document.documentElement.dataset.theme;
  const media = theme ? (theme === "dark" ? "all" : "not all") : "(prefers-color-scheme: dark)";
  for (const source of document.querySelectorAll<HTMLSourceElement>("source[data-dark]")) source.media = media;
}
updatePictures();
new MutationObserver(updatePictures).observe(document.documentElement, { attributeFilter: ["data-theme"] });
startMotion();
startSmoothScroll();
startDrop();
startFaq();
startThemeToggle();
warmEditorOnIdle();
