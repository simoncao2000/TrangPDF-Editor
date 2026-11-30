import { createDemo } from "./demo";

export const reduced = matchMedia("(prefers-reduced-motion: reduce)");

/** @returns Nothing. Observes the hero and draws each illustration on its first appearance. */
export function startMotion() {
  const tilt = document.querySelector<HTMLElement>("#tilt")!;
  const outer = tilt.parentElement!;
  const play = createDemo(document.querySelector("#hero-shot")!);
  const nativeScroll = CSS.supports("animation-timeline: scroll(root block)");
  let frame = 0;
  let heroVisible = false;
  let heroStart = outer.offsetTop;

  /** @returns Nothing. Updates navigation, tilt fallback and demo visibility together. */
  function update() {
    frame = 0;
    if (!nativeScroll && heroVisible) {
      const end = Math.max(1, heroStart - 0.3 * innerHeight);
      const amount = Math.min(1, Math.max(0, 1 - scrollY / end));
      tilt.style.transform = reduced.matches
        ? "none"
        : `perspective(1400px) rotateX(${14 * amount}deg)
        scale(${1 - amount * 0.06})`;
    }
    play(!document.hidden && heroVisible && scrollY >= heroStart - 0.3 * innerHeight);
  }
  /** @returns Nothing. Coalesces scroll and resize notifications. */
  function schedule() {
    if (nativeScroll || (!heroVisible && !frame)) return;
    if (!frame) frame = requestAnimationFrame(update);
  }
  if (!nativeScroll) {
    addEventListener("scroll", schedule, { passive: true });
    addEventListener("resize", () => {
      heroStart = outer.offsetTop;
      schedule();
    });
  }
  reduced.addEventListener("change", schedule);
  document.addEventListener("visibilitychange", schedule);
  const heroObserver = new IntersectionObserver(
    ([entry]) => {
      heroVisible = entry.isIntersecting;
      if (heroVisible) schedule();
      else play(false);
    },
    { rootMargin: "100px 0px" },
  );
  heroObserver.observe(outer);
  if (!nativeScroll) update();
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.intersectionRatio < 0.35) continue;
        entry.target.classList.add("drawn");
        observer.unobserve(entry.target);
      }
    },
    { threshold: 0.35 },
  );
  for (const svg of document.querySelectorAll(".drawing")) {
    svg.classList.add("draw-ready");
    observer.observe(svg);
  }
}
