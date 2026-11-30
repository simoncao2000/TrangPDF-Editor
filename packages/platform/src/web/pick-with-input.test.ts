import { afterEach, beforeEach, expect, it } from "bun:test";
import { pickWithInput } from "./web-file-adapter";

type Listener = () => void;

/** A minimal stand-in for a file input that records DOM attachment. */
class FakeInput {
  type = "";
  accept = "";
  tabIndex = 0;
  style: Record<string, string> = {};
  files: File[] | null = null;
  attached = false;
  listeners = new Map<string, Listener>();
  setAttribute() {}
  addEventListener(name: string, fn: Listener) {
    this.listeners.set(name, fn);
  }
  click() {}
  remove() {
    this.attached = false;
  }
  fire(name: string) {
    this.listeners.get(name)?.();
  }
}

const globals = globalThis as unknown as Record<string, unknown>;
let input: FakeInput;
const saved = { document: globals.document, window: globals.window };

beforeEach(() => {
  input = new FakeInput();
  globals.document = {
    createElement: () => input,
    body: {
      append(node: FakeInput) {
        node.attached = true;
      },
    },
  };
  globals.window = { addEventListener() {}, removeEventListener() {} };
});

afterEach(() => {
  globals.document = saved.document;
  globals.window = saved.window;
});

it("attaches the input while open, then removes it and resolves the chosen file", async () => {
  const pending = pickWithInput();
  expect(input.attached).toBe(true);
  expect(input.style.opacity).toBe("0");
  expect(input.style.pointerEvents).toBe("none");
  const file = new File(["%PDF"], "a.pdf");
  input.files = [file];
  input.fire("change");
  expect(await pending).toBe(file);
  expect(input.attached).toBe(false);
});

it("resolves null and detaches on cancel", async () => {
  const pending = pickWithInput();
  input.fire("cancel");
  expect(await pending).toBeNull();
  expect(input.attached).toBe(false);
});
