import type { Meta, StoryObj } from "@storybook/react-vite";
import { EditorFixture } from "../../../stories/fixtures";
import { PhoneDocumentMenu } from "./PhoneDocumentMenu";

const meta = { title: "Shell/PhoneDocumentMenu", component: PhoneDocumentMenu } satisfies Meta<
  typeof PhoneDocumentMenu
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Light: Story = {
  globals: { theme: "light", viewport: { value: "phone" } },
  args: { hasFields: true },
  /** @param args The document menu props. @returns The menu in the editor. */
  render: (args) => (
    <EditorFixture sample={args.hasFields ? "form" : "text"} path="/?panel=more">
      <PhoneDocumentMenu {...args} />
    </EditorFixture>
  ),
};

export const Dark: Story = { ...Light, globals: { theme: "dark", viewport: { value: "phone" } } };
export const WithoutFields: Story = { ...Light, args: { hasFields: false } };
