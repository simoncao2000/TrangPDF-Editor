import type { Meta, StoryObj } from "@storybook/react-vite";
import { EditorFixture } from "../../../stories/fixtures";
import { Workbench } from "./Workbench";

const meta = { title: "Shell/Workbench", component: Workbench } satisfies Meta<typeof Workbench>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  /** @returns The component in the routed editor. */
  render: () => (
    <EditorFixture sample="text" path="/">
      <Workbench />
    </EditorFixture>
  ),
};
