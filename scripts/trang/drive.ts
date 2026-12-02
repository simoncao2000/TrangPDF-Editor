import { resolve } from "node:path";
import { chromium, devices, webkit, type Page } from "playwright";
import {
  bounds,
  corpus,
  dblclickCenter,
  download,
  editWord,
  inspectPdf,
  openPdf,
  paintTime,
  palette,
} from "../../e2e/helpers";
import { pdfName, viewportSize, type Step } from "./args";
import { editorUrl, withServer } from "./server";

import { firstLine, launchBrowser } from "./process";

/** @param page Editor tab. @param target Role/name, text, or CSS. @returns The matching locator. */
function locator(page: Page, target: string) {
  const colon = target.indexOf(":");
  const kind = target.slice(0, colon);
  const name = target.slice(colon + 1);
  if (colon < 0) throw new Error("Expected role:name, text:content, or css:selector");
  if (kind === "text") return page.getByText(name);
  if (kind === "css") return page.locator(name);
  return page.getByRole(kind as Parameters<Page["getByRole"]>[0], { name: name || undefined });
}

/** @param out Artifact directory. @param name File label. @returns An output PNG path. */
function screenshotPath(out: string, name: string) {
  if (!/^[\w.-]+$/.test(name)) throw new Error("Invalid screenshot name");
  return resolve(out, name.endsWith(".png") ? name : name + ".png");
}

/** @param page Editor tab. @param step Parsed step. @param evidence Artifact directory and step index.
 * @returns Step evidence, when applicable.
 */
async function perform(page: Page, { verb, args }: Step, { out, index }: { out: string; index: number }) {
  const target = args[0]!;
  switch (verb) {
    case "open": {
      // An explicit open after an existing document needs the start screen for openPdf.
      if (await page.locator("[data-page]").count()) {
        await page.reload();
        await waitForStart(page);
      }
      return { value: { firstMs: await openPdf(page, corpus(pdfName(target))) } };
    }
    case "paint": {
      const number = Number(target);
      if (!Number.isSafeInteger(number) || number < 1) throw new Error("Expected a positive page number");
      await paintTime(page, number);
      return { value: { page: number } };
    }
    case "palette":
      return { value: await palette(page, target) };
    case "click":
      return { value: await locator(page, target).click() };
    case "tap":
      return { value: await locator(page, target).tap() };
    case "dblclick":
      return { value: await dblclickCenter(page, locator(page, target)) };
    case "drag":
      return { value: await locator(page, target).dragTo(locator(page, args[1]!)) };
    case "type":
      return { value: await page.keyboard.insertText(target) };
    case "press":
      return { value: await page.keyboard.press(target) };
    case "edit-word":
      return { value: await editWord(page, target) };
    case "wait":
      return { value: await (/^\d+$/.test(target) ? Bun.sleep(Number(target)) : locator(page, target).waitFor()) };
    case "viewport": {
      const value = viewportSize(target);
      await page.setViewportSize(value);
      return { value };
    }
    case "bounds":
      return { value: await bounds(locator(page, target)) };
    case "aria": {
      const snapshot = await (target ? locator(page, target) : page.locator("body")).ariaSnapshot();
      const path = resolve(out, "aria-" + index + ".txt");
      const bytes = await Bun.write(path, snapshot + "\n");
      return { value: { path, bytes }, artifact: path };
    }
    case "shot": {
      const path = screenshotPath(out, target);
      await page.screenshot({ path });
      return { value: path, artifact: path };
    }
    case "save": {
      const path = resolve(out, pdfName(target));
      await download(page, path);
      return { value: await inspectPdf(path), artifact: path };
    }
    case "eval":
      return { value: await page.evaluate(target) };
  }
}

/** @param page Editor tab. @returns Once the development server has loaded the editor. */
function waitForStart(page: Page) {
  return page.getByRole("heading", { name: "Drop a PDF here", exact: true }).waitFor({ timeout: 20_000 });
}

/** @param options Browser and editor options. @param steps Ordered actions. @param out Artifact directory.
 * @returns Server and step evidence.
 */
export async function drive(options: { url?: string; device: string; pdf?: string }, steps: Step[], out: string) {
  return withServer(
    async (url, root) => {
      const results: unknown[] = [{ url, root }];
      const artifacts: string[] = [];
      const { browser, close } = await launchBrowser(options.device === "iphone" ? webkit : chromium);
      try {
        const device =
          options.device === "desktop"
            ? { viewport: { width: 1440, height: 900 }, hasTouch: true }
            : devices[options.device === "iphone" ? "iPhone 14" : "Pixel 7"];
        const page = await browser.newPage(device);
        page.setDefaultTimeout(8000);
        /** @returns Nothing. */
        function disableNativeSave() {
          Object.defineProperty(window, "showSaveFilePicker", { value: undefined });
        }
        await page.addInitScript(disableNativeSave);
        await page.goto(editorUrl(url).href);
        await waitForStart(page);
        if (steps[0]?.verb !== "open") {
          await openPdf(page, corpus(options.pdf ?? "text.pdf"));
        }
        for (const [index, step] of steps.entries()) {
          const { value, artifact } = await perform(page, step, { out, index: index + 1 });
          results.push({ step: step.verb, value });
          if (artifact) artifacts.push(artifact);
        }
        return { results, artifacts };
      } catch (error) {
        return {
          ok: false,
          results: [...results, { error: firstLine(error instanceof Error ? error.message : String(error)) }],
          artifacts,
        };
      } finally {
        await close();
      }
    },
    { explicit: options.url, reuse: true },
  );
}
