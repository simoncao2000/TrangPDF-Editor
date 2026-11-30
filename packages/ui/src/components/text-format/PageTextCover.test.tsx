import { expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { coverTransform } from "./cover-transform";
import { PageTextCover } from "./PageTextCover";

it.each(["Dean List 7 times recipient", "Dean", ""])("covers the full source line while displaying %j", (draft) => {
  const markup = renderToStaticMarkup(
    <PageTextCover background="rgb(20, 40, 90)" width={283} height={24}>
      <span contentEditable suppressContentEditableWarning>
        {draft}
      </span>
    </PageTextCover>,
  );
  expect(markup).toContain("background-color:rgb(20, 40, 90)");
  expect(markup).toContain("min-width:283px");
  expect(markup).toContain("min-height:24px");
});

it("rotates about the element centre when only rotation is set", () => {
  expect(coverTransform(100, 20, 1, 90)).toEqual({ transform: "rotate(90deg)", origin: "center" });
  expect(coverTransform(100, 20, 1, 0)).toBeUndefined();
});

it("scales down and rotates about the inflated centre when inflated", () => {
  expect(coverTransform(100, 20, 2, 90)).toEqual({
    transform: "scale(0.5) translate(100px, 20px) rotate(90deg) translate(-100px, -20px)",
    origin: "0 0",
  });
  expect(coverTransform(100, 20, 2, 0)).toEqual({ transform: "scale(0.5)", origin: "0 0" });
});

it("scales the outline offset with the inflation", () => {
  const markup = renderToStaticMarkup(<PageTextCover background="#fff" width={10} height={10} inflate={2} />);
  expect(markup).toContain("outline-offset:2px");
});
