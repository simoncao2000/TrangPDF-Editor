import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { EditorFixture } from "../../../stories/fixtures";
import { PhoneDocumentMenu } from "./PhoneDocumentMenu";
import { PhoneTopBar } from "./phone/PhoneTopBar";

const meta = { title: "Shell/PhoneDocumentMenu", component: PhoneDocumentMenu } satisfies Meta<
  typeof PhoneDocumentMenu
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Light: Story = {
  globals: { theme: "light", viewport: { value: "phone" } },
  args: { anchorId: "document-menu", hasFields: true },
  /** @param args The document menu props. @returns The menu in the editor. */
  render: (args) => (
    <EditorFixture sample={args.hasFields ? "form" : "text"} path="/?panel=more">
      <PhoneTopBar hasFields={args.hasFields} />
    </EditorFixture>
  ),
};

export const Dark: Story = { ...Light, globals: { theme: "dark", viewport: { value: "phone" } } };
export const WithoutFields: Story = { ...Light, args: { anchorId: "document-menu", hasFields: false } };

export const ThemeChoices: Story = {
  ...Light,
  /** @param context The document menu and interactions. @returns After opening the theme choices. */
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("menuitem", { name: "Settings" }));
    await expect(canvas.getByRole("menuitemradio", { name: "System" })).toBeVisible();
  },
};

export const NarrowThemeChoices: Story = {
  ...ThemeChoices,
  globals: { theme: "light", viewport: { value: "narrowPhone" } },
};
