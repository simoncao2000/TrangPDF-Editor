import { expect, test } from "playwright/test";
import { corpus, openPdf, palette, rendered, stroke } from "./helpers";

/** RangeField height on main, with a fine pointer. */
const MAIN_RANGE = { height: 22 };
/** ColorSwatches button size on main, with a fine pointer. */
const MAIN_SWATCH = 30;

test.describe("fine pointer desktop sizing", () => {
  test.use({ viewport: { width: 1440, height: 900 }, hasTouch: false });

  test("desktop mouse keeps range and swatch sizes from main", async ({ page }) => {
    await page.goto("/app");
    await openPdf(page, corpus("three-pages.pdf"));
    const paper = (await (await rendered(page, 1)).boundingBox())!;
    await stroke(page, "Draw", { x: paper.x + 80, y: paper.y + 200, width: 200, height: 20 });
    await palette(page, ">Select");
    await page.getByRole("button", { name: "Drawing", exact: true }).click();
    await expect(page.locator(".range-field").first()).toBeVisible();
    expect(await page.evaluate(() => matchMedia("(pointer: fine)").matches)).toBe(true);
    const range = await page.locator(".range-field").first().boundingBox();
    expect(range!.height).toBe(MAIN_RANGE.height);
    const swatch = await page.locator('[role="radiogroup"] [role="radio"]').first().boundingBox();
    expect(swatch!.width).toBe(MAIN_SWATCH);
    expect(swatch!.height).toBe(MAIN_SWATCH);
  });
});
