import { unionBounds } from "./line-range";
import { pageFrame, type FontStyle, type PageTextObject } from "@pdf-editor/core";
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

/** @param props The selected example. @returns A sample page with line or range frames. */
function Resume({ selected }: { readonly selected: boolean }) {
  const [first, ...rest] = RESUME.slice(-3);
  const chosen = selected && first ? ([first, ...rest] as const) : null;
  return (
    <svg width={PAGE.width} height={PAGE.height} className="bg-white" role="img" aria-label="Résumé">
      {RESUME.filter((line) => !chosen?.includes(line)).map((line) => (
        <ParagraphFrame key={line.id} bounds={line.bounds} text={line.text} frame={FRAME} />
      ))}
      {chosen && <ParagraphFrame bounds={unionBounds(chosen)} rangeId="resume" text="" frame={FRAME} selected />}
      {RESUME.map((line) => (
        <text
          key={line.id}
          x={line.bounds.x}
          y={PAGE.height - line.runs![0]!.baseline!.y}
          fontSize={line.fontSize}
          fontWeight={line.style.bold ? 700 : 400}
        >
          {line.text}
        </text>
      ))}
    </svg>
  );
}

export const IndividualLines: Story = {
  /** @returns A sample with individual edit outlines. */
  render: () => <Resume selected={false} />,
};

export const SelectedRange: Story = {
  /** @returns A sample with a shared outline around three selected lines. */
  render: () => <Resume selected />,
};
