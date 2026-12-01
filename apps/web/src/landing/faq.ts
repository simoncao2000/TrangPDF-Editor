const nativeMotion =
  CSS.supports("selector(details::details-content)") &&
  CSS.supports("interpolate-size", "allow-keywords") &&
  CSS.supports("transition-behavior", "allow-discrete");
const motion = matchMedia("screen and (prefers-reduced-motion: no-preference)");
const running = new Map<HTMLDetailsElement, Animation>();

/**
 * @param faq Section that supplies the disclosure styles.
 * @returns Whether native details content keeps its height for the start of a closing transition.
 */
function canAnimateNatively(faq: Element) {
  if (!nativeMotion || !motion.matches) return false;
  // Some engines parse the transition declarations but still collapse details content immediately.
  const probe = faq.querySelector("details")!.cloneNode(true) as HTMLDetailsElement;
  probe.style.position = "absolute";
  probe.style.visibility = "hidden";
  probe.open = true;
  faq.append(probe);
  const openHeight = probe.offsetHeight;
  probe.open = false;
  const canClose = openHeight > probe.querySelector("summary")!.offsetHeight + 1 && probe.offsetHeight === openHeight;
  probe.remove();
  return canClose;
}

/**
 * @param row Disclosure to resize.
 * @param open Whether to expand the answer.
 * @returns Nothing. Commits the native closed state after the fallback animation finishes.
 */
function resizeAnswer(row: HTMLDetailsElement, open: boolean) {
  const start = row.getBoundingClientRect().height;
  running.get(row)?.cancel();
  const summary = row.querySelector("summary")!;
  const styles = getComputedStyle(row);
  row.open = true;
  row.toggleAttribute("data-faq-closing", !open);
  row.setAttribute("data-faq-animating", "");
  const end = open
    ? row.getBoundingClientRect().height
    : summary.getBoundingClientRect().height + parseFloat(styles.borderBottomWidth);
  const duration = styles.getPropertyValue("--faq-duration").trim();
  const animation = row.animate([{ height: `${start}px` }, { height: `${end}px` }], {
    duration: parseFloat(duration) * (duration.endsWith("ms") ? 1 : 1000),
    easing: styles.getPropertyValue("--landing-ease").trim(),
  });
  running.set(row, animation);
  animation.onfinish = () => {
    if (running.get(row) === animation) finishResize(row, open);
  };
}

/**
 * @param row Disclosure with a fallback animation.
 * @param open Final state of the disclosure.
 * @returns Nothing. Restores intrinsic sizing and the settled chevron.
 */
function finishResize(row: HTMLDetailsElement, open: boolean) {
  running.get(row)?.cancel();
  running.delete(row);
  row.open = open;
  row.removeAttribute("data-faq-closing");
  row.removeAttribute("data-faq-animating");
}

/** @returns Nothing. Enhances native disclosures and supports dismissal with Escape. */
export function startFaq() {
  const faq = document.querySelector("#faq")!;
  const native = canAnimateNatively(faq);
  if (!native) {
    faq.setAttribute("data-faq-fallback", "");
    faq.addEventListener("click", (event) => {
      if (event.defaultPrevented || !motion.matches || !(event.target instanceof Element)) return;
      const row = event.target.closest("summary")?.parentElement;
      if (!(row instanceof HTMLDetailsElement)) return;
      event.preventDefault();
      resizeAnswer(row, !row.open || row.hasAttribute("data-faq-closing"));
    });
    motion.addEventListener("change", () => {
      for (const row of running.keys()) finishResize(row, !row.hasAttribute("data-faq-closing"));
    });
  }
  faq.addEventListener("keydown", (event) => {
    if (!(event instanceof KeyboardEvent) || event.key !== "Escape" || !(event.target instanceof Element)) return;
    const row = event.target.closest<HTMLDetailsElement>("details[open]");
    if (!row) return;
    if (native || !motion.matches) row.open = false;
    else if (!row.hasAttribute("data-faq-closing")) resizeAnswer(row, false);
    row.querySelector("summary")?.focus({ preventScroll: true });
  });
}
