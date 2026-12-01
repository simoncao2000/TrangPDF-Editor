import { expect, test, type Locator } from "playwright/test";
import { corpus, openPdf, palette } from "./helpers";

const names = ["Courier", "Courier-Bold", "Courier-Oblique"];

/** @param locator A text outline. @returns Its page-relative x, y, width and height. */
async function geometry(locator: Locator) {
  return locator.evaluate((node) => {
    const box = node.getBoundingClientRect();
    const page = node.closest("[data-page]")!.getBoundingClientRect();
    return [box.x - page.x, box.y - page.y, box.width, box.height];
  });
}

test("marquee selects three lines, centers the range, and undoes it in one step", async ({ page }) => {
  await page.goto("/app");
  await openPdf(page, corpus("fonts-standard14.pdf"));
  await palette(page, ">Edit text");
  const lines = names.map((name) => page.getByRole("button", { name: `Edit text: ${name}`, exact: true }));
  const [first, , third] = lines;
  if (!first || !third) throw new Error("Expected three lines");
  await third.scrollIntoViewIfNeeded();
  const before = await Promise.all(lines.map(geometry));
  const a = (await first.boundingBox())!;
  const b = (await third.boundingBox())!;
  await page.mouse.move(a.x - 6, a.y - 6);
  await page.mouse.down();
  await page.mouse.move(a.x + 20, b.y + b.height / 2, { steps: 10 });
  for (const line of lines) await expect(line).toHaveAttribute("aria-pressed", "true");
  const range = page.getByRole("button", { name: "Selected text range" });
  await expect(range).toHaveCount(0);
  await page.mouse.up();
  await expect(range).toHaveCount(1);
  await expect(range).toHaveAttribute("stroke-dasharray", "4 3");

  const centre = page.getByRole("button", { name: "Align centre" });
  await centre.click();
  await expect
    .poll(async () => {
      const x = await Promise.all(lines.map(geometry));
      const centers = x.map(([left, , width]) => left! + width! / 2);
      return Math.max(...centers) - Math.min(...centers);
    })
    .toBeLessThan(0.5);
  await page.keyboard.press("Escape");
  await expect(range).toHaveCount(0);
  await palette(page, ">Undo");
  await palette(page, ">Edit text");
  await expect.poll(() => Promise.all(lines.map(geometry))).toEqual(before);

  await first.dblclick();
  const after = await geometry(page.locator("[data-text-editor-outline]"));
  after.forEach((value, index) => expect(Math.abs(value - before[0]![index]!)).toBeLessThanOrEqual(0.5));
});

test("Shift toggles lines and dragging the range moves its members together", async ({ page }) => {
  await page.goto("/app");
  await openPdf(page, corpus("fonts-standard14.pdf"));
  await palette(page, ">Edit text");
  const [first, second, third] = names.map((name) =>
    page.getByRole("button", { name: `Edit text: ${name}`, exact: true }),
  );
  if (!first || !second || !third) throw new Error("Expected three lines");
  const range = page.getByRole("button", { name: "Selected text range" });
  await first.click();
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await expect(range).toHaveCount(0);
  await third.click({ modifiers: ["Shift"] });
  await expect(range).toHaveCount(1);
  await third.click({ modifiers: ["Shift"] });
  await expect(range).toHaveCount(0);
  await second.click({ modifiers: ["Shift"] });
  await expect(range).toHaveCount(1);

  const lines = [first, second, third];
  const before = await Promise.all(lines.map(geometry));
  const box = (await range.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height;
  await page.keyboard.down("Alt");
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 32, y, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up("Alt");

  await expect
    .poll(async () => (await Promise.all(lines.map(geometry))).map(([left], i) => Math.round(left! - before[i]![0]!)))
    .toEqual([32, 32, 0]);
  await palette(page, ">Undo");
  await palette(page, ">Edit text");
  await expect.poll(() => Promise.all(lines.map(geometry))).toEqual(before);
});
