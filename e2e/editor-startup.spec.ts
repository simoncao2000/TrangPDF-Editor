import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "playwright/test";
import { corpus } from "./helpers";

interface PageDraw {
  readonly time: number;
  readonly width: number;
  readonly height: number;
  readonly cssWidth: number;
  readonly cssHeight: number;
  readonly fitWidth: number;
  readonly dpr: number;
}

declare global {
  interface Window {
    editorStartup: { first?: PageDraw; fitted?: PageDraw };
  }
}

/** @param page Browser tab. @returns When the draw recorder and automatic file drop are installed. */
async function recordStartup(page: Page): Promise<void> {
  const bytes = Array.from(await readFile(corpus("text.pdf")));
  await page.addInitScript((data) => {
    window.editorStartup = {};
    const drawImage = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = new Proxy(drawImage, {
      /** @param draw Native draw operation. @param context Canvas context. @param args Draw arguments. @returns Void. */
      apply(draw, context: CanvasRenderingContext2D, args) {
        Reflect.apply(draw, context, args);
        const canvas = context.canvas;
        if (!canvas.matches('[data-page][aria-label="Page 1"] canvas[data-page-canvas]')) return;
        const view = canvas.closest<HTMLElement>("[data-document-pages]")!;
        const pageBox = canvas.closest<HTMLElement>("[data-page]")!;
        const padding = pageBox.offsetTop;
        const { width: cssWidth, height: cssHeight } = canvas.getBoundingClientRect();
        const fitWidth = view.clientWidth - 2 * padding;
        const { width, height } = canvas;
        const dpr = devicePixelRatio;
        const drawInfo = { time: performance.now(), width, height, cssWidth, cssHeight, fitWidth, dpr };
        window.editorStartup.first ??= drawInfo;
        if (Math.abs(cssWidth - fitWidth) < 2 && Math.abs(width - dpr * cssWidth) < 2) {
          window.editorStartup.fitted ??= drawInfo;
        }
      },
    });

    /** @returns Nothing. Opens the sample as soon as the editor registers its window drop listener. */
    function openWhenReady() {
      if (document.querySelector("main h2")?.textContent !== "Drop a PDF here") {
        requestAnimationFrame(openWhenReady);
        return;
      }
      requestAnimationFrame(() => {
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(new File([Uint8Array.from(data)], "text.pdf", { type: "application/pdf" }));
        for (const type of ["dragenter", "dragover", "drop"]) {
          document.body.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer }));
        }
      });
    }

    requestAnimationFrame(openWhenReady);
  }, bytes);
}

/** @param page Browser tab. @returns The first draw and the first draw at the viewport's fit width. */
async function readDraws(page: Page): Promise<{ first: PageDraw; fitted: PageDraw }> {
  await page.waitForFunction(() => window.editorStartup.fitted, undefined, { timeout: 15_000 });
  return page.evaluate(() => ({ first: window.editorStartup.first!, fitted: window.editorStartup.fitted! }));
}

test(
  "editor startup draws the first page at fit width and starts only one engine worker",
  /** @param fixtures The browser page. @returns Completion of the startup check. */
  async ({ page }) => {
    test.skip(!process.env.E2E_PROD, "Requires production chunk names");
    let workerRequests = 0;
    /** @param request The browser request. @returns Nothing. */
    page.on("request", (request) => {
      if (/\/assets\/engine\.worker-/.test(request.url())) workerRequests++;
    });
    /** @returns Nothing. Records when the page asks the browser to start the engine worker. */
    await page.addInitScript(() => {
      window.Worker = new Proxy(window.Worker, {
        /**
         * @param Worker The native worker constructor.
         * @param args The constructor arguments.
         * @param newTarget The constructor invoked by the caller.
         * @returns The new worker.
         */
        construct(Worker, args, newTarget) {
          if (/\/assets\/engine\.worker-/.test(String(args[0]))) performance.mark("engine-worker-construction");
          return Reflect.construct(Worker, args, newTarget);
        },
      });
    });
    await recordStartup(page);
    await page.goto("/app");
    const { first, fitted } = await readDraws(page);
    expect(first).toEqual(fitted);
    expect(Math.abs(first.height - first.cssHeight * first.dpr)).toBeLessThan(2);
    expect(page.workers().filter((worker) => /\/assets\/engine\.worker-/.test(worker.url()))).toHaveLength(1);
    expect(workerRequests).toBe(1);

    /** @returns When the page started worker construction and the editor entry fetch on the same clock. */
    const { workerStart, entryStart } = await page.evaluate(() => {
      const worker = performance.getEntriesByName("engine-worker-construction", "mark")[0];
      const entry = performance
        .getEntriesByType("resource")
        .find((resource) => /\/assets\/editor-entry-/.test(resource.name));
      return { workerStart: worker?.startTime ?? Infinity, entryStart: entry?.startTime ?? -Infinity };
    });
    expect(workerStart).toBeLessThanOrEqual(entryStart);
  },
);

test("editor startup buffers PDFium when the server sends the wrong Wasm MIME type", async ({ page }) => {
  test.skip(!process.env.E2E_PROD, "Requires production Wasm assets");
  let requests = 0;
  await page.route("**/pdfium-*.wasm", async (route) => {
    requests++;
    const response = await route.fetch({ headers: { "Accept-Encoding": "identity" } });
    await route.fulfill({ response, contentType: "application/octet-stream" });
  });
  await recordStartup(page);
  await page.goto("/app");

  const { first, fitted } = await readDraws(page);
  expect(first).toEqual(fitted);
  expect(requests).toBeGreaterThanOrEqual(1);
});

test("editor startup shows the file-open error when PDFium initialization fails", async ({ page }) => {
  test.skip(!process.env.E2E_PROD, "Requires production Wasm assets");
  const pageErrors: Error[] = [];
  page.on("pageerror", (error) => pageErrors.push(error));
  await page.route("**/pdfium-*.wasm", (route) => route.fulfill({ status: 503 }));
  await recordStartup(page);
  await page.goto("/app");

  await expect(page.getByRole("dialog", { name: "The PDF engine stopped" })).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test("editor startup draws the first page @perf", async ({ page }, info) => {
  test.skip(!process.env.E2E_PROD, "Requires production assets");
  const cdp = await page.context().newCDPSession(page);
  const samples = [];
  await recordStartup(page);
  await cdp.send("Network.enable");
  for (const scenario of ["cold Fast 4G + 4× CPU", "cold localhost", "warm localhost"]) {
    const throttled = scenario.startsWith("cold Fast");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: throttled });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttled ? 4 : 1 });
    // Chrome DevTools' Fast 4G preset in bytes/s and simulated request latency.
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: throttled ? 165 : 0,
      downloadThroughput: throttled ? 1_012_500 : -1,
      uploadThroughput: throttled ? 168_750 : -1,
    });
    if (scenario === "cold localhost") await cdp.send("Network.clearBrowserCache");
    await page.goto("/app", { waitUntil: "commit" });
    const { first, fitted } = await readDraws(page);
    const wasm = await page.workers()[0]!.evaluate(() => {
      const resource = (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).find((entry) =>
        entry.name.includes("/pdfium-"),
      );
      return resource?.toJSON();
    });
    expect(wasm.decodedBodySize).toBeGreaterThan(wasm.encodedBodySize);
    if (throttled) expect(wasm.duration).toBeGreaterThan(1000);
    expect(wasm.transferSize === 0).toBe(scenario === "warm localhost");
    samples.push({
      scenario,
      firstDrawMs: Math.round(first.time),
      firstFittedDrawMs: Math.round(fitted.time),
      firstBitmap: `${first.width}×${first.height}`,
      wasmMs: Math.round(wasm.duration),
      wasmWireBytes: wasm.transferSize,
    });
  }
  await info.attach("editor startup timings", {
    body: JSON.stringify(samples, null, 2),
    contentType: "application/json",
  });
});
