import Lenis from "lenis";

const scrollKeys = new Set([" ", "PageUp", "PageDown", "ArrowUp", "ArrowDown", "Home", "End"]);

/**
 * @param reducedMotion Whether the user prefers reduced motion.
 * @param finePointer Whether the primary pointer is fine.
 * @returns Whether to smooth wheel scrolling.
 */
export function shouldSmoothScroll(reducedMotion: boolean, finePointer: boolean): boolean {
  return !reducedMotion && finePointer;
}

/** @param target The destination section. @returns Nothing. Focuses the section without scrolling. */
function focusTarget(target: HTMLElement): void {
  if (target.tabIndex < 0 && !target.hasAttribute("tabindex")) {
    target.tabIndex = -1;

    /** @returns Nothing. Restores the section's original tab behavior. */
    function restoreTabIndex(): void {
      target.removeAttribute("tabindex");
    }

    target.addEventListener("blur", restoreTabIndex, { once: true });
  }
  target.focus({ preventScroll: true });
}

/** @returns Nothing. Installs wheel smoothing for eligible landing page visitors. */
export function startSmoothScroll(): void {
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = matchMedia("(pointer: fine)");
  let lenis: Lenis | undefined;
  let frame: number | undefined;

  /** @param time The animation frame timestamp. @returns Nothing. Advances active scrolling. */
  function tick(time: number): void {
    frame = undefined;
    if (lenis?.isScrolling !== "smooth") return;
    lenis.raf(time);
    if (lenis.isScrolling === "smooth") frame = requestAnimationFrame(tick);
  }

  /** @returns Nothing. Queues a frame after Lenis receives wheel input or an anchor destination. */
  function queueFrame(): void {
    if (!lenis || frame !== undefined) return;
    lenis.time = 0;
    frame = requestAnimationFrame(tick);
  }

  /** @returns Nothing. Cancels inertia at the current native scroll position. */
  function cancelInertia(): void {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    if (lenis?.isScrolling !== "smooth") return;
    lenis.stop();
    lenis.start();
  }

  /** @returns Nothing. Stops smoothing when browser find, restoration, or the scrollbar moves the viewport. */
  function onNativeScroll(): void {
    if (lenis && Math.abs(lenis.actualScroll - lenis.animatedScroll) > 1) cancelInertia();
  }

  /** @param event The key press. @returns Nothing. Yields to the browser's keyboard scrolling. */
  function onKeyDown(event: KeyboardEvent): void {
    if (scrollKeys.has(event.key)) cancelInertia();
  }

  /** @param event The click. @returns Nothing. Scrolls eligible fragment links with native history and focus. */
  function onClick(event: MouseEvent): void {
    if (!lenis || event.defaultPrevented || event.button !== 0) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href^="#"]') : null;
    if (!link || link.target || link.hasAttribute("download")) return;
    const target = document.getElementById(link.hash.slice(1));
    if (!target) return;

    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, "", link.hash);
    focusTarget(target);
    lenis.scrollTo(target);
    queueFrame();
  }

  /** @returns Nothing. Releases the instance for native scrolling or page restoration. */
  function disconnect(): void {
    cancelInertia();
    lenis?.destroy();
    lenis = undefined;
  }

  /** @returns Nothing. Syncs the wheel listener with the current media preferences. */
  function connect(): void {
    if (!shouldSmoothScroll(reducedMotion.matches, finePointer.matches)) {
      disconnect();
    } else if (!lenis) {
      lenis = new Lenis({ allowNestedScroll: true, lerp: 0.1, wheelMultiplier: 0.85 });
      lenis.on("virtual-scroll", queueFrame);
    }
  }

  reducedMotion.addEventListener("change", connect);
  finePointer.addEventListener("change", connect);
  window.addEventListener("pagehide", disconnect);
  window.addEventListener("pageshow", connect);
  window.addEventListener("popstate", cancelInertia);
  window.addEventListener("scroll", onNativeScroll, { passive: true });
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("click", onClick);
  connect();
}
