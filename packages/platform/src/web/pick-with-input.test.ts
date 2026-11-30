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
const saved = {
  document: globals.document,
  window: globals.window,
  setTimeout: globals.setTimeout,
  clearTimeout: globals.clearTimeout,
};
let windowListeners = new Map<string, Listener>();
let timers: Listener[] = [];

/** Runs the pending settle timers, as if the focus delay elapsed. */
function settle(): void {
  const due = timers;
  timers = [];
  for (const fn of due) fn();
}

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
  windowListeners = new Map();
  globals.window = {
    addEventListener(name: string, fn: Listener) {
      windowListeners.set(name, fn);
    },
    removeEventListener(name: string) {
      windowListeners.delete(name);
    },
  };
  timers = [];
  globals.setTimeout = (fn: Listener) => timers.push(fn);
  globals.clearTimeout = () => {
    timers = [];
  };
});

afterEach(() => {
  globals.document = saved.document;
  globals.window = saved.window;
  globals.setTimeout = saved.setTimeout;
  globals.clearTimeout = saved.clearTimeout;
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

it("keeps waiting after an early focus and still returns a late choice", async () => {
  const pending = pickWithInput();
  windowListeners.get("focus")?.();
  settle();
  expect(input.attached).toBe(true);
  const file = new File(["%PDF"], "late.pdf");
  input.files = [file];
  input.fire("change");
  expect(await pending).toBe(file);
  expect(input.attached).toBe(false);
});

it("resolves null when focus returns again with no file after a real cancel", async () => {
  const pending = pickWithInput();
  windowListeners.get("focus")?.();
  settle();
  expect(input.attached).toBe(true);
  windowListeners.get("focus")?.();
  settle();
  expect(await pending).toBeNull();
  expect(input.attached).toBe(false);
});
