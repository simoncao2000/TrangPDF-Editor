import { expect, mock, test } from "bun:test";
import { createDocumentSession, movePageTextGroup, pdfRectToScreen, type PageFrame } from "@pdf-editor/core";
import { corpusFile, createTestEngine } from "../../../../core/src/testing/fixtures";
import type { PointerEvent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DrawingSurface } from "../annotations/DrawingSurface";
import { commitPageDraft } from "./draft-commands";
import { isEditClick, openTextHit, pageHit } from "./page-hit";
import { useAnnotationUi } from "../../state/annotation-store";
import { EditorContext, type EditorContextValue } from "../../editor/context";
import { useTextDrag, type TextDrag } from "./use-text-drag";

/** @returns The fixture page and a session with real hit testing and undo. */
async function openPage() {
  const session = createDocumentSession(await createTestEngine());
  await session.load({ name: "text.pdf", bytes: corpusFile("text.pdf") });
  return { session, page: session.store.getState().pages[0]!.id };
}

test("only a stationary click or short touch tap edits", () => {
  expect(isEditClick("mouse", 3, 800, false)).toBe(true);
  expect(isEditClick("mouse", 4, 80, false)).toBe(false);
  expect(isEditClick("mouse", 0, 80, true)).toBe(false);
  expect(isEditClick("touch", 1, 100, false)).toBe(true);
  expect(isEditClick("touch", 1, 500, false)).toBe(false);
  expect(isEditClick("touch", 5, 100, false)).toBe(false);
});

test("switching lines opens the clicked line after the current edit commits", async () => {
  const { session, page } = await openPage();
  const edit = mock();
  const insert = mock();
  const first = { x: 100, y: 708 };
  const hit = await pageHit(session, page, first);
  if (!hit || hit === "occupied") throw new Error("Missing first line");
  openTextHit(hit, "line", edit, insert);
  expect(edit).toHaveBeenCalledWith(hit);
  const pendingCommit = Promise.resolve().then(() =>
    commitPageDraft(session, page, hit, { runs: [{ ...hit.runs![0]!, text: "Changed line" }], delta: { x: 0, y: 0 } }),
  );
  const second = await pageHit(session, page, { x: 100, y: 680 }, { tool: "select", pendingCommit });
  if (!second || second === "occupied") throw new Error("Missing second line");
  openTextHit(second, "line", edit, insert);
  expect(edit).toHaveBeenLastCalledWith(second);
  expect((await session.textObjectAt(page, first))?.text).toBe("Changed line");
  openTextHit(second, "paper", edit, insert);
  openTextHit("occupied", "line", edit, insert);
  openTextHit(null, "line", edit, insert);
  expect(insert).not.toHaveBeenCalled();
  openTextHit(null, "paper", edit, insert);
  expect(insert).toHaveBeenCalledTimes(1);
  expect(edit).toHaveBeenCalledTimes(2);
});

test("an Edit text frame opens at the release point on click and moves without opening on drag", async () => {
  const { session, page } = await openPage();
  const from = { x: 100, y: 708 };
  const object = (await session.textObjectAt(page, from))!;
  const frame: PageFrame = { cropBox: { x: 0, y: 0, width: 612, height: 792 }, zoom: 1, rotation: 0 };
  const box = pdfRectToScreen(object.bounds, frame);
  const center = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  const open = mock();
  let drag!: TextDrag;
  /** @returns An empty render that initializes the pointer handlers. */
  function Harness() {
    drag = useTextDrag(
      frame,
      (lines, dx, dy) => session.dispatch((content) => movePageTextGroup(content, page, lines, { dx, dy })),
      open,
    );
    return null;
  }
  renderToStaticMarkup(<Harness />);
  const press = {
    clientX: box.left,
    clientY: center.y,
    pointerId: 1,
    button: 0,
    currentTarget: { setPointerCapture: mock() },
    stopPropagation: mock(),
  } as unknown as PointerEvent<SVGElement>;
  const click = { ...press, clientX: press.clientX + 1 };
  drag.onPointerDown(press, object);
  drag.onPointerMove(click);
  drag.onPointerUp(click);
  expect(open).toHaveBeenCalledWith(object, { x: click.clientX, y: click.clientY });
  open.mockClear();
  const release = { ...press, clientY: center.y + 100 };
  drag.onPointerDown(press, object);
  drag.onPointerMove(release);
  drag.onPointerUp(release);
  expect(open).not.toHaveBeenCalled();
  await session.settled();
  expect(await session.textObjectAt(page, from)).toBeNull();
  session.undo();
  expect((await session.textObjectAt(page, from))?.bounds).toEqual(object.bounds);
});

test.each([
  { group: false, dx: 52, expected: 52 },
  { group: true, dx: 52, expected: 55 },
  { group: true, dx: 4, expected: 4 },
])("drag with group=$group and dx=$dx commits a displacement of $expected", ({ group, dx, expected }) => {
  const frame: PageFrame = { cropBox: { x: 0, y: 0, width: 400, height: 600 }, zoom: 0.75, rotation: 0 };
  const template = {
    text: "Line",
    fontSize: 10,
    color: { r: 0, g: 0, b: 0 },
    style: { family: "sans" as const, bold: false, italic: false },
  };
  const first = { ...template, id: "first", bounds: { x: 40, y: 400, width: 40, height: 10 } };
  const second = { ...template, id: "second", bounds: { x: 45, y: 385, width: 75, height: 10 } };
  const other = { ...template, id: "other", bounds: { x: 175, y: 340, width: 20, height: 10 } };
  const move = mock();
  let drag!: TextDrag;
  /** @returns An empty render that initializes the pointer handlers. */
  function Harness() {
    drag = useTextDrag(frame, move, undefined, [first, second, other]);
    return null;
  }
  renderToStaticMarkup(<Harness />);
  const start = {
    clientX: 50,
    clientY: 195,
    pointerId: 1,
    pointerType: "mouse",
    button: 0,
    currentTarget: { setPointerCapture: mock() },
    stopPropagation: mock(),
  } as unknown as PointerEvent<SVGElement>;
  const end = { ...start, clientX: start.clientX + dx };
  const lines = group ? [first, second] : [first];
  drag.onPointerDown(start, first, lines);
  drag.onPointerMove(end);
  drag.onPointerUp(end);
  expect(move).toHaveBeenCalledTimes(1);
  expect(move.mock.calls[0]?.slice(0, 2)).toEqual([lines, expected]);
});

test.each(["ink", "highlight"] as const)("%s cursor uses a fine 14px nib", (tool) => {
  const frame: PageFrame = { cropBox: { x: 0, y: 0, width: 100, height: 100 }, rotation: 0, zoom: 1 };
  const markup = renderToStaticMarkup(
    <EditorContext.Provider value={{} as EditorContextValue}>
      <svg>
        <DrawingSurface
          pageId="page"
          tool={tool}
          style={useAnnotationUi.getState().styles[tool]}
          frame={frame}
          width={100}
          height={100}
          onCreate={mock()}
          onTextAt={mock()}
        />
      </svg>
    </EditorContext.Provider>,
  );
  const svg = decodeURIComponent(markup);
  expect(svg).toContain('width="14"');
  expect(svg).toContain('stroke-width="2"');
  expect(svg).toContain('stroke-width="1"');
  expect(svg).toContain('fill="#2a2a26"');
  expect(svg).not.toContain("M12 19h8");
});
