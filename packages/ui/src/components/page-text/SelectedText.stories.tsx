import { editPageText } from "@pdf-editor/core";
import { expect, waitFor, within } from "storybook/test";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect } from "react";
import { useEditorServices } from "../../editor/hooks";
import { EditorFixture, PageFixture } from "../../../stories/fixtures";
import { useTextSelection } from "../../state/text-selection-store";
import { usePageTextObjects } from "../annotations/use-page-annotations";
import { PageCanvas } from "../viewer/PageCanvas";
import { PageTextLayer } from "./PageTextLayer";

const meta = { title: "Page Text/SelectedText" } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/** @param props The sample page. @returns The live text layer with a settled selection. */
function SelectedLines({
  state = "settled",
  ...props
}: Parameters<typeof PageTextLayer>[0] & { state?: "dragging" | "settled" | "uneditable" | "keyboard" }) {
  const { id, revision } = props.page;
  const objects = usePageTextObjects(id, revision, true);
  useEffect(() => {
    if (!objects.length || state === "keyboard") return;
    const select = useTextSelection.getState().select;
    select({
      pageId: id,
      rects: state === "uneditable" ? [{ x: 10, y: 100, width: 40, height: 10 }] : objects.map(({ bounds }) => bounds),
      text: objects.map(({ text }) => text).join("\n"),
      settled: state !== "dragging",
    });
    return () => select(null);
  }, [id, objects, state]);
  if (!objects.length) return <p role="status">Reading sample text…</p>;
  return (
    <>
      <PageCanvas
        docId={props.page.docId}
        pageIndex={props.page.sourceIndex}
        rotation={props.page.rotation}
        revision={revision}
        width={props.width}
        height={props.height}
        priority={0}
      />
      <PageTextLayer {...props} />
    </>
  );
}

export const Default: Story = {
  /** @returns The multi-line selection on a sample PDF page. */
  render: () => (
    <EditorFixture sample="text">
      <PageFixture>
        {/** @param props The sample page geometry. @returns The text layer. */}
        {(props) => <SelectedLines {...props} />}
      </PageFixture>
    </EditorFixture>
  ),
  /** @param context The rendered story. @returns When the frame is visible. */
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole("button", { name: "Format" });
    await waitFor(() => expect(canvasElement.querySelector("[data-text-range]")).toBeInTheDocument());
  },
};

export const FormatOpen: Story = {
  ...Default,
  /** @param context The rendered story. @returns When paragraph format controls are visible. */
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(await within(canvasElement).findByRole("button", { name: "Format" }));
    await within(canvasElement.ownerDocument.body).findByRole("dialog", { name: "Paragraph options" });
  },
};

export const Dragging: Story = {
  /** @returns The text tint while the selection is moving. */
  render: () => (
    <EditorFixture sample="text">
      <PageFixture>
        {/** @param props The sample page geometry. @returns The drag preview. */}
        {(props) => <SelectedLines {...props} state="dragging" />}
      </PageFixture>
    </EditorFixture>
  ),
};

export const Uneditable: Story = {
  /** @returns The menu and frame for a selection that cannot be formatted. */
  render: () => (
    <EditorFixture sample="text">
      <PageFixture>
        {/** @param props The sample page geometry. @returns The uneditable selection. */}
        {(props) => <SelectedLines {...props} state="uneditable" />}
      </PageFixture>
    </EditorFixture>
  ),
  /** @param context The rendered story. @returns When the text actions are visible. */
  play: async ({ canvasElement }) => {
    const menu = await within(canvasElement).findByRole("toolbar", { name: "Selected text" });
    await expect(within(menu).queryByRole("button", { name: "Format" })).toBeNull();
    await expect(canvasElement.querySelector("[data-text-range]")).toBeInTheDocument();
  },
};

export const NarrowMenu: Story = {
  ...Default,
  globals: { viewport: { value: "phone" } },
};

export const NarrowFormatOpen: Story = {
  ...FormatOpen,
  globals: { viewport: { value: "phone" } },
};

/** @param props The live sample page. @returns A text layer and a keyboard action that edits its document. */
function StaleSelectionSample(props: Parameters<typeof PageTextLayer>[0]) {
  const { session } = useEditorServices();
  const { id } = props.page;
  /** @returns Completion of deleting one of the selected lines. */
  const deleteLine = async () => {
    const [first] = await session.readTextObjects(id);
    if (!first) throw new Error("Expected an editable line");
    session.dispatch((content) => editPageText(content, id, first, []));
    await session.settled();
  };
  return (
    <>
      <SelectedLines {...props} state="keyboard" />
      <button type="button" onClick={deleteLine}>
        Delete first line
      </button>
    </>
  );
}

export const FormatDismissedAfterEdit: Story = {
  /** @returns A sample whose selected text can be deleted during formatting. */
  render: () => (
    <EditorFixture sample="text">
      <PageFixture>
        {/** @param props The sample page geometry. @returns The live text layer. */}
        {(props) => <StaleSelectionSample {...props} />}
      </PageFixture>
    </EditorFixture>
  ),
  /** @param context The rendered story. @returns When the stale selection and controls have been removed. */
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const surface = await canvas.findByRole("group", { name: "Page text layer" });
    surface.focus();
    await userEvent.keyboard("{Shift>}{ArrowDown}{/Shift}");
    await userEvent.click(await canvas.findByRole("button", { name: "Format" }));
    await body.findByRole("toolbar", { name: "Text formatting" });
    canvas.getByRole("button", { name: "Delete first line" }).focus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => {
      expect(body.queryByRole("toolbar", { name: "Text formatting" })).not.toBeInTheDocument();
      expect(canvas.queryByRole("toolbar", { name: "Selected text" })).not.toBeInTheDocument();
      expect(canvasElement.querySelector("[data-text-range]")).not.toBeInTheDocument();
    });
    surface.focus();
    await userEvent.keyboard("{Shift>}{ArrowDown}{/Shift}");
    await canvas.findByRole("button", { name: "Format" });
    expect(useTextSelection.getState().selection?.text).toBe("Check before you walk");
  },
};
