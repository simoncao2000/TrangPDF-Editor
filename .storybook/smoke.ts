import { chromium } from "playwright";
import { openStory, serveStories, storyIds } from "../scripts/trang/story-server";

const ids = await storyIds();
const server = serveStories();

try {
  const executablePath = process.env.STORYBOOK_CHROME;
  const browser = await chromium.launch({ executablePath });
  try {
    const failures: string[] = [];
    /** @returns Nothing once this browser worker has checked its stories. */
    const check = async () => {
      const page = await browser.newPage();
      let errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      for (let id = ids.shift(); id; id = ids.shift()) {
        errors = [];
        try {
          await openStory(page, server.url, id);
          const alert = await page
            .locator("#storybook-root [role=alert], .sb-show-errordisplay #error-message")
            .allTextContents();
          if (errors.length || alert.length) throw new Error([...errors, ...alert].join(" / "));
          if (id === "primitives-dialog--confirmation") {
            await page.getByRole("button", { name: "Open dialog" }).click();
            await page.locator("dialog[open]").waitFor();
            await page.keyboard.press("Escape");
            await page.locator("dialog[open]").waitFor({ state: "hidden" });
          }
          if (id === "primitives-dropdownmenu--default") {
            await page.getByRole("button", { name: "Zoom" }).press("Enter");
            await page.getByRole("menu", { name: "Zoom" }).waitFor();
            await page.keyboard.press("Escape");
            await page.getByRole("menu", { name: "Zoom" }).waitFor({ state: "hidden" });
          }
          if (id === "text-formatting-fontpicker--default") {
            await page.getByRole("combobox", { name: "Search fonts" }).fill("Helvetica");
            await page
              .getByRole("listbox", { name: "Fonts" })
              .getByRole("option", { name: /Helvetica/ })
              .first()
              .waitFor();
          }
        } catch (error) {
          failures.push(`${id}: ${errors[0] ?? String(error)}`);
        }
      }
      await page.close();
    };
    const count = ids.length;
    await Promise.all([check(), check()]);
    if (failures.length) throw new Error(failures.join("\n"));
    console.log(`Passed ${count} Storybook browser checks.`);
  } finally {
    await browser.close();
  }
} finally {
  server.stop(true);
}
