import { isAbsolute, relative, resolve } from "node:path";
import type { Page } from "playwright";

/** @returns The built story IDs. */
export async function storyIds() {
  const output = resolve("storybook-static");
  const index: { entries: Record<string, { type: string }> } = await Bun.file(resolve(output, "index.json")).json();
  return Object.entries(index.entries)
    .filter(([, entry]) => entry.type === "story")
    .map(([id]) => id);
}

/** @returns A local static Storybook server. */
export function serveStories() {
  const output = resolve("storybook-static");
  return Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    /** @param request A request from the isolated browser. @returns A built Storybook asset. */
    async fetch(request) {
      const path = resolve(output, "." + new URL(request.url).pathname);
      const asset = Bun.file(path);
      const local = relative(output, path);
      if (local.startsWith("..") || isAbsolute(local) || !(await asset.exists())) {
        return new Response(null, { status: 404 });
      }
      return new Response(asset);
    },
  });
}

/** @param page Browser tab. @param url Static server URL. @param id Story ID. @returns When the story is ready. */
export async function openStory(page: Page, url: URL, id: string) {
  await page.setViewportSize({ width: /phone|sheet/.test(id) ? 390 : 1440, height: 900 });
  await page.goto(new URL(`iframe.html?id=${id}&viewMode=story`, url).href);
  await page.waitForFunction(
    () => {
      const root = document.getElementById("storybook-root");
      const loading = /^Opening sample PDF…|^Reading sample text…/.test(root?.textContent ?? "");
      return !!root?.firstElementChild && !loading;
    },
    undefined,
    { timeout: 12_000 },
  );
}
