import { groupParagraphs, pageFrame, type FontStyle, type PageTextObject } from "@pdf-editor/core";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ParagraphFrame } from "./ParagraphFrame";

const meta = { title: "Page Text/ParagraphFrame" } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const REGULAR: FontStyle = { family: "sans", bold: false, italic: false };
const BOLD: FontStyle = { ...REGULAR, bold: true };
const BLACK = { r: 0, g: 0, b: 0 };
const ZOOM = 1;
const PAGE = { x: 0, y: 0, width: 612, height: 360 };
const FRAME = pageFrame({ cropBox: PAGE, rotation: 0 }, 0, ZOOM);

/**
 * One line of the sample résumé.
 * @param id The line id.
 * @param text What it says.
 * @param at Left edge, baseline and width in PDF points.
 * @param look Font size in points and the face.
 * @returns The line as the engine reports it.
 */
function line(
  id: string,
  text: string,
  at: readonly [number, number, number],
  look: { size: number; style: FontStyle } = { size: 10, style: REGULAR },
): PageTextObject {
  const [x, baseline, width] = at;
  const { size, style } = look;
  return {
    id,
    text,
    bounds: { x, y: baseline - 0.2 * size, width, height: 1.2 * size },
    fontSize: size,
    color: BLACK,
    style,
    runs: [
      {
        text,
        fontSize: size,
        bold: style.bold,
        italic: false,
        underline: false,
        color: BLACK,
        baseline: { x, y: baseline },
      },
    ],
  };
}

const RESUME: readonly PageTextObject[] = [
  line("name", "Jane Doe", [50, 330, 120], { size: 24, style: BOLD }),
  line("role", "Senior Engineer", [50, 296, 90], { size: 10, style: BOLD }),
  line("co", ", Acme", [144, 296, 40]),
  line("date", "2020 – 2024", [480, 296, 70], { size: 10, style: BOLD }),
  line("m1", "•", [62, 282, 4]),
  line("b1", "Led a team of five", [72, 282, 200]),
  line("m2", "•", [62, 268, 4]),
  line("b2a", "Shipped the editor to a million users across", [72, 268, 478]),
  line("b2b", "every platform", [72, 254, 80]),
  line("d1", "I build tools that make documents easy to change and", [50, 224, 498]),
  line("d2", "keep their layout intact while people edit them in the", [50, 212, 500]),
  line("d3", "browser.", [50, 200, 40]),
];

export const ResumeBlocks: Story = {
  parameters: { docs: { description: { story: "One dashed frame per paragraph; wrapped lines share a frame." } } },
  /** @returns A sample résumé page with a frame around each detected paragraph. */
  render: () => (
    <svg
      width={PAGE.width}
      height={PAGE.height}
      className="bg-white"
      role="img"
      aria-label="Résumé with paragraph frames"
    >
      {groupParagraphs(RESUME).map((paragraph) => (
        <ParagraphFrame
          key={paragraph.id}
          paragraph={paragraph}
          text={RESUME.filter((l) => paragraph.lineIds.includes(l.id))
            .map((l) => l.text)
            .join(" ")}
          frame={FRAME}
        />
      ))}
      {RESUME.map((l) => (
        <text
          key={l.id}
          x={l.bounds.x}
          y={PAGE.height - l.runs![0]!.baseline!.y}
          fontSize={l.fontSize}
          fontWeight={l.style.bold ? 700 : 400}
        >
          {l.text}
        </text>
      ))}
    </svg>
  ),
};

export const SelectedBlock: Story = {
  parameters: {
    docs: { description: { story: "A paragraph selected for formatting keeps its dashed frame, tinted." } },
  },
  /** @returns The résumé with its first bullet paragraph selected. */
  render: () => {
    const [first] = groupParagraphs(RESUME).filter((paragraph) => paragraph.lines.some((l) => l.marker));
    return (
      <svg width={PAGE.width} height={PAGE.height} className="bg-white" role="img" aria-label="Selected paragraph">
        {groupParagraphs(RESUME).map((paragraph) => (
          <ParagraphFrame
            key={paragraph.id}
            paragraph={paragraph}
            text={paragraph.id}
            frame={FRAME}
            selected={paragraph.id === first?.id}
          />
        ))}
      </svg>
    );
  },
};
