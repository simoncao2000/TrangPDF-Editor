import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { EditorFixture, PageFixture } from "../../../stories/fixtures";
import { mark } from "../../../stories/sample-data";
import { useAnnotationUi } from "../../state/annotation-store";
import { PhoneTools } from "./PhoneTools";

const meta = {
  title: "Shell/PhoneTools",
  component: PhoneTools,
  /** @returns Cleanup restoring the tool selection after the story. */
  beforeEach: () => {
    const previous = useAnnotationUi.getState();
    useAnnotationUi.getState().setTool("select");
    return () => useAnnotationUi.setState(previous);
  },
} satisfies Meta<typeof PhoneTools>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  globals: { theme: "light", viewport: { value: "phone" } },
  /** @returns The tool dock in a positioned editor. */
  render: () => (
    <EditorFixture sample="text" path="/">
      <div className="relative h-dvh">
        <PhoneTools />
      </div>
    </EditorFixture>
  ),
  /** @param context The dock and its interactions. @returns After verifying one-tap menus. */
  play: async ({ canvas, userEvent }) => {
    const markup = await canvas.findByRole("button", { name: /^Markup/ });
    await userEvent.click(markup);
    await expect(markup).toHaveAttribute("aria-pressed", "true");
    const menu = await canvas.findByRole("menu", { name: "Markup" });
    await userEvent.click(within(menu).getByRole("menuitemradio", { name: "Underline" }));
    await expect(menu).not.toBeInTheDocument();

    const draw = canvas.getByRole("button", { name: /^Draw/ });
    await userEvent.click(draw);
    const drawing = canvas.getByRole("dialog", { name: "Draw options" });
    await expect(within(drawing).getByRole("slider", { name: "Line width" })).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await expect(draw).toHaveFocus();

    await userEvent.click(canvas.getByRole("button", { name: "More tools" }));
    await userEvent.click(canvas.getByRole("menuitemradio", { name: "Shapes" }));
    await userEvent.click(canvas.getByRole("button", { name: /^Shapes:/ }));
    const shapes = canvas.getByRole("menu", { name: "Shapes" });
    await userEvent.click(within(shapes).getByRole("menuitemradio", { name: "Ellipse" }));
    await expect(canvas.getByRole("button", { name: /^Shapes: Ellipse/ })).toHaveAttribute("aria-pressed", "true");
  },
};

export const MarkupWithOptions: Story = {
  ...Default,
  /** @param context The dock and interactions. @returns After opening Markup on the first tap. */
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: /^Markup/ }));
    await expect(canvas.getByRole("slider", { name: "Opacity" })).toBeVisible();
    await expect(canvas.getByRole("menu", { name: "Markup" })).toBeVisible();
  },
};

export const MoreOpen: Story = {
  ...Default,
  /** @param context The dock and interactions. @returns After opening More on the first tap. */
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "More tools" }));
    await expect(canvas.getByRole("menu", { name: "More tools" })).toBeVisible();
  },
};

export const Dark: Story = { ...Default, globals: { theme: "dark", viewport: { value: "phone" } } };

export const SelectedAnnotation: Story = {
  globals: { theme: "light", viewport: { value: "phone" } },
  /** @returns The dock with a selectable highlight from the fixture document. */
  render: () => (
    <EditorFixture sample="highlighted" path="/">
      <div className="relative h-dvh">
        <PageFixture>
          {({ page }) => (
            <button
              type="button"
              className="min-h-11"
              onClick={() => useAnnotationUi.getState().select({ pageId: page.id, id: mark.id })}
            >
              Select highlight
            </button>
          )}
        </PageFixture>
        <PhoneTools />
      </div>
    </EditorFixture>
  ),
  /** @param context The dock and its interactions. @returns After opening the selected highlight's properties. */
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Select highlight" }));
    await userEvent.click(
      within(canvas.getByRole("toolbar", { name: "Tools" })).getByRole("button", { name: /^Select/ }),
    );
    const sheet = await canvas.findByRole("dialog", { name: "Properties" });
    await expect(await within(sheet).findByRole("heading", { name: "Highlight" })).toBeVisible();
    await expect(within(sheet).getByRole("slider", { name: "Opacity" })).toBeVisible();
  },
};

export const SelectedAnnotationDark: Story = {
  ...SelectedAnnotation,
  globals: { theme: "dark", viewport: { value: "phone" } },
};

export const NarrowSelectedProperties: Story = {
  ...SelectedAnnotation,
  parameters: {
    viewport: {
      options: {
        narrowPhone: {
          name: "Phone (320 px)",
          styles: { width: "320px", height: "667px" },
        },
      },
    },
  },
  globals: { theme: "light", viewport: { value: "narrowPhone" } },
};

export const NarrowShapesOptions: Story = {
  ...NarrowSelectedProperties,
  render: Default.render,
  /** @param context The dock and interactions. @returns After opening the shape tool options. */
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "More tools" }));
    await userEvent.click(canvas.getByRole("menuitemradio", { name: "Shapes" }));
    await userEvent.click(canvas.getByRole("button", { name: /^Shapes:/ }));
    await expect(canvas.getByRole("slider", { name: "Line width" })).toBeVisible();
  },
};
