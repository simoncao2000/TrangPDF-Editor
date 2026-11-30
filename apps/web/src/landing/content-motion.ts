/** @returns Nothing. Plays each content entrance once, after the element reaches the viewport. */
function startContentMotion() {
  if (typeof IntersectionObserver !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const elements = document.querySelectorAll("[data-reveal]");
  const ready = new Set<Element>();
  const observer = new IntersectionObserver(reveal, { threshold: 0, rootMargin: "0px 0px -10% 0px" });

  /**
   * @param entries Content positions reported by the observer.
   * @returns Nothing. Starts each entrance once its target and any preceding feature copy have entered.
   */
  function reveal(entries: IntersectionObserverEntry[]) {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting && target.classList.contains("reveal-pending")) ready.add(target);
      else ready.delete(target);
    }
    for (const target of elements) {
      if (!ready.has(target)) continue;
      if (target.matches(".feature > .crop")) {
        const copy = target.parentElement?.querySelector("p.reveal-pending");
        if (copy && copy.getBoundingClientRect().bottom > 0) continue;
      }
      finish(target);
      target.classList.add("revealed");
    }
  }

  /** @param element Reveal target. @returns Nothing. Clears its pending state and observer. */
  function finish(element: Element) {
    ready.delete(element);
    observer.unobserve(element);
    element.classList.remove("reveal-pending", "revealed");
  }

  /** @returns Nothing. Skips entrances above a linked section when jumping there. */
  function skipPastAnchor() {
    const anchor = document.getElementById(location.hash.slice(1));
    if (!anchor) return;
    for (const element of elements) {
      if (!(element.compareDocumentPosition(anchor) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
      finish(element);
    }
  }

  /** @param event Focus change. @returns Nothing. Shows content immediately when reached by keyboard. */
  function skipOnFocus(event: FocusEvent) {
    const element = (event.target as Element | null)?.closest("[data-reveal]");
    if (element) finish(element);
  }

  for (const element of elements) {
    if (element.getBoundingClientRect().top < innerHeight) continue;
    element.classList.add("reveal-pending");
    observer.observe(element);
  }
  skipPastAnchor();
  addEventListener("hashchange", skipPastAnchor);
  document.addEventListener("focusin", skipOnFocus);
  document.documentElement.classList.add("reveal-ready");
}

/** @returns Nothing. Reads the initial positions after the browser restores the scroll offset. */
function startAfterScrollRestoration() {
  requestAnimationFrame(startContentMotion);
}

addEventListener("pageshow", startAfterScrollRestoration, { once: true });
