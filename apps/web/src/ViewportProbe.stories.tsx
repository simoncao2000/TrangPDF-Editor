import type { Meta, StoryObj } from "@storybook/react-vite";
import ViewportProbe from "./ViewportProbe";

const meta = { title: "Debug/Viewport probe", component: ViewportProbe } satisfies Meta<typeof ViewportProbe>;
export default meta;

/** @returns The probe above a scrollable sample page with a focusable control. */
function SamplePage() {
  return (
    <>
      <ViewportProbe />
      <div data-document-pages="" className="mx-auto mt-30 h-72 max-w-sm overflow-auto bg-canvas p-2">
        <div data-page="" className="h-96 bg-paper p-4">
          <label className="text-ink">
            Sample input
            <input className="block rounded-sm border border-line bg-raised px-2 py-1 text-base" />
          </label>
        </div>
      </div>
    </>
  );
}

export const Default: StoryObj<typeof meta> = { render: SamplePage };
