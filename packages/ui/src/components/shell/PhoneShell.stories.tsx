import type { Meta, StoryObj } from "@storybook/react-vite";
import { EditorFixture } from "../../../stories/fixtures";
import { PhoneShell } from "./PhoneShell";

const meta = { title: "Shell/PhoneShell", component: PhoneShell } satisfies Meta<typeof PhoneShell>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  /** @returns The component in the routed editor. */
  render: () => (
    <EditorFixture sample="form" path="/">
      <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)]">
        <PhoneShell />
      </div>
    </EditorFixture>
  ),
};

export const PhoneLight: Story = {
  ...Default,
  globals: { theme: "light", viewport: { value: "phone" } },
};

export const PhoneDark: Story = {
  ...PhoneLight,
  globals: { theme: "dark", viewport: { value: "phone" } },
};
