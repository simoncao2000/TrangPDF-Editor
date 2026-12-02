import { useEffect, useState } from "react";

type EventName =
  "start" | "focusin" | "focusout" | "viewport resize" | "viewport scroll" | "window scroll" | "pages scroll";

interface Entry {
  readonly event: EventName;
  readonly ms: number;
  readonly scale: number | undefined;
  readonly width: number | undefined;
  readonly height: number | undefined;
  readonly offsetTop: number | undefined;
  readonly pageTop: number | undefined;
  readonly innerHeight: number;
  readonly fontSize: string | undefined;
  readonly pageWidth: number | undefined;
  readonly pageY: number | undefined;
}

/** @param value A viewport scale or distance. @returns A compact value, or a dash when unavailable. */
function format(value: number | undefined): string {
  return value === undefined ? "—" : String(Number(value.toFixed(3)));
}

/** @returns A noninteractive, in-memory history of viewport and focus measurements. */
export default function ViewportProbe() {
  const [entries, setEntries] = useState<readonly Entry[]>([]);

  useEffect(() => {
    const start = performance.now();
    const viewport = window.visualViewport;
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    let lastPage: Element | null = null;

    /** @param event The event label. @param target The element gaining or losing focus. @returns Nothing. */
    const record = (event: EventName, target?: EventTarget | null) => {
      const active = document.activeElement;
      const focusPage = (target instanceof Element ? target : active)?.closest("[data-page]");
      if (focusPage) lastPage = focusPage;
      const page = (lastPage?.isConnected ? lastPage : document.querySelector("[data-page]"))?.getBoundingClientRect();
      const entry: Entry = {
        event,
        ms: Math.round(performance.now() - start),
        scale: viewport?.scale,
        width: viewport?.width,
        height: viewport?.height,
        offsetTop: viewport?.offsetTop,
        pageTop: viewport?.pageTop,
        innerHeight: window.innerHeight,
        fontSize: active ? getComputedStyle(active).fontSize : undefined,
        pageWidth: page?.width,
        pageY: page?.top,
      };
      setEntries((previous) => [entry, ...previous.slice(0, 11)]);
    };

    document.addEventListener("focusin", (event) => record("focusin", event.target), options);
    document.addEventListener("focusout", (event) => record("focusout", event.target), options);
    viewport?.addEventListener("resize", () => record("viewport resize"), options);
    viewport?.addEventListener("scroll", () => record("viewport scroll"), options);
    window.addEventListener("scroll", () => record("window scroll"), options);
    document.addEventListener(
      "scroll",
      (event) => {
        if (event.target instanceof Element && event.target.matches("[data-document-pages]")) record("pages scroll");
      },
      { ...options, capture: true },
    );
    record("start");
    return () => listeners.abort();
  }, []);

  return (
    <section
      aria-label="Viewport probe"
      className="pointer-events-none fixed inset-x-1 top-1 z-70 rounded-sm bg-inverse p-1.5 text-on-inverse"
    >
      <div className="font-mono text-2xs leading-tight font-semibold">Viewport probe · newest first · CSS px</div>
      <ol className="font-mono text-2xs leading-tight tabular-nums">
        {entries.map((entry, index) => (
          <li key={index}>
            <div>
              {entry.ms}ms {entry.event} · scale={format(entry.scale)} · {format(entry.width)}×{format(entry.height)}
            </div>
            <div>
              offsetTop={format(entry.offsetTop)} pageTop={format(entry.pageTop)} ih={entry.innerHeight} font=
              {entry.fontSize ?? "—"} · page width={format(entry.pageWidth)} top={format(entry.pageY)}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
