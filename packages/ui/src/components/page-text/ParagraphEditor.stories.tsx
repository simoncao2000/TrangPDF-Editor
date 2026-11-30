import type { FontStyle, PageTextObject } from "@pdf-editor/core";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { EditorFixture, PageFixture } from "../../../stories/fixtures";
import { ParagraphEditor } from "./ParagraphEditor";

const meta = { title: "Page Text/ParagraphEditor" } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const REGULAR: FontStyle = { family: "sans", bold: false, italic: false };
const BLACK = { r: 0, g: 0, b: 0 };
const SIZE = 10;
const PITCH = 14;
const WIDTH = 470;

/**
 * One wrapped line of the sample résumé.
 * @param id The line id.
 * @param text What it says.
 * @param at Left edge, baseline and width in PDF points.
 * @returns The line as the engine reports it.
 */
function line(id: string, text: string, at: readonly [number, number, number]): PageTextObject {
  const [x, baseline, width] = at;
  return {
    id,
    text,
    bounds: { x, y: baseline - 0.2 * SIZE, width, height: 1.2 * SIZE },
    fontSize: SIZE,
    color: BLACK,
    style: REGULAR,
    runs: [
      {
        text,
        fontFamily: "Helvetica",
        fontSize: SIZE,
        bold: false,
        italic: false,
        underline: false,
        color: BLACK,
        baseline: { x, y: baseline },
      },
    ],
  };
}

const DESCRIPTION = [
  line("d1", "I build tools that make documents easy to change and", [72, 640, WIDTH]),
  line("d2", "keep their layout intact while people edit them in the", [72, 640 - PITCH, WIDTH]),
  line("d3", "browser.", [72, 640 - 2 * PITCH, 40]),
];
const BULLET = [
  line("b1", "• Shipped the editor to a million users across", [72, 560, WIDTH]),
  line("b2", "every platform", [84, 560 - PITCH, 80]),
];

/**
 * Renders the paragraph editor over the sample page.
 * @param lines The paragraph's lines.
 * @returns A story render function.
 */
function open(lines: readonly PageTextObject[]): Story["render"] {
  return () => (
    <EditorFixture sample="text">
      <PageFixture>
        {/** @param page The sample page geometry. @returns The editor on the page. */}
        {({ page, frame }) => (
          <ParagraphEditor lines={lines} pageId={page.id} revision={page.revision} frame={frame} onDone={fn()} />
        )}
      </PageFixture>
    </EditorFixture>
  );
}

export const ResumeDescription: Story = {
  parameters: { docs: { description: { story: "A three-line description opened as one text that rewraps." } } },
  render: open(DESCRIPTION),
};

export const HangingBullet: Story = {
  parameters: { docs: { description: { story: "A bullet keeps its hanging indent on the continuation line." } } },
  render: open(BULLET),
};
