import { expect, mock, test } from "bun:test";
import { MENUS } from "./action";
import before from "./__fixtures__/menu-titles.json";
import { buildContext } from "./context";
import { label, matches, parse } from "./keys";
import { registry } from "./registry";
import { runActionKey } from "./use-action-keys";
import { allowsEditableShortcut } from "../hooks/use-shortcut";

/** @returns A clean two-page document and observable editor services. */
function inputs() {
  const pages = ["first", "second"].map((id, sourceIndex) => ({
    id,
    sourceIndex,
    source: "file",
    rotation: 0 as const,
  }));
  return {
    doc: { status: "clean", pages, selection: [], undoLabel: null, redoLabel: null },
    actions: {
      undo: mock(),
      redo: mock(),
      save: mock(),
      saveAs: mock(),
      remove: mock(),
      rotate: mock(),
      closeTab: mock(),
    },
    layout: {
      pagesOpen: true,
      propertiesOpen: false,
      toolOrientation: "vertical",
      toolPosition: null,
      togglePages: mock(),
      toggleProperties: mock(),
      resetTools: mock(),
      turnTools: mock(),
    },
    viewer: { currentPage: 0, goToPage: mock(), setZoomMode: mock(), zoomBy: mock() },
    mode: "read",
    canSaveInPlace: true,
    inserting: false,
    setMode: mock(),
    select: mock(),
    setTool: mock(),
    setTheme: mock(),
    startExport: mock(),
    startInsert: mock(),
    openFile: mock(),
    showPalette: mock(),
  } satisfies Parameters<typeof buildContext>[0];
}

test("all menu titles retain their original order", () => {
  const list = registry(buildContext(inputs()));
  for (const menu of MENUS) expect(list.filter((a) => a.menu === menu).map((a) => a.title)).toEqual(before[menu]);
});

test("each active mode and file adapter has unique IDs and unambiguous shortcuts", () => {
  for (const mode of ["organize", "read"] as const) {
    for (const canSaveInPlace of [false, true]) {
      const list = registry(buildContext({ ...inputs(), mode, canSaveInPlace }));
      expect(new Set(list.map((a) => a.id)).size).toBe(list.length);
      const keys = list.flatMap((action) => {
        if (!action.keys) return [];
        expect(action.title.trim()).toBeTruthy();
        return [action.keys, ...(action.aliases ?? [])].map((key) => label(key, false));
      });
      expect(new Set(keys).size).toBe(keys.length);
    }
  }
});

test("file, history, layout and tool actions follow the current state", () => {
  const state = inputs();
  const ctx = buildContext({
    ...state,
    canSaveInPlace: false,
    inserting: true,
    doc: { ...state.doc, status: "saving", undoLabel: "Rotate pages" },
    layout: { ...state.layout, pagesOpen: false, toolOrientation: "horizontal" },
  });
  const list = new Map(registry(ctx).map((a) => [a.id, a]));
  expect(list.get("save")).toMatchObject({ title: "Download", enabled: false });
  expect(list.has("save-as")).toBe(false);
  expect(list.get("import-pages")?.enabled).toBe(false);
  expect(list.get("undo")).toMatchObject({ title: "Undo rotate pages", enabled: false });
  expect(list.get("toggle-pages")?.title).toBe("Show Pages panel");
  expect(list.get("turn-tools")?.title).toBe("Turn tools upright");
  expect(list.get("tool-ink")?.enabled).toBe(false);
  expect(list.get("reset-tools")?.enabled).toBe(true);
  expect(list.has("delete-pages")).toBe(false);
});

test("organize actions use the selection and protect the last page", () => {
  const state = inputs();
  for (const selection of [[], ["second"], ["first", "second"]]) {
    const ctx = buildContext({ ...state, mode: "organize", doc: { ...state.doc, selection } });
    const list = new Map(registry(ctx).map((a) => [a.id, a]));
    expect(list.get("delete-pages")?.enabled).toBe(selection.length === 1);
    expect(list.get("organize")?.title).toBe("Back to reading");
    list.get("rotate-cw")?.run();
    expect(state.actions.rotate).toHaveBeenLastCalledWith(selection.length ? selection : ["first"], 90);
    list.get("escape-organize")?.run();
    if (selection.length) expect(state.select).toHaveBeenCalledWith([]);
    else expect(state.setMode).toHaveBeenCalledWith("read");
  }
});

test("shortcuts match exact modifiers and display in platform order", () => {
  const keys = parse("Mod+Shift+Z");
  const event = { key: "Z", shiftKey: true, metaKey: true, ctrlKey: false, altKey: false };
  expect(matches(event, keys)).toBe(true);
  expect(matches({ ...event, metaKey: false, ctrlKey: true }, keys)).toBe(true);
  expect(matches({ ...event, altKey: true }, keys)).toBe(false);
  expect(matches(event, parse("Mod+Z"))).toBe(false);
  expect(label(keys, true)).toBe("⌘⇧Z");
  expect(label(keys, false)).toBe("Ctrl+Shift+Z");
  expect(() => parse("Other+Z")).toThrow();
});

test("editable fields allow action modifiers and keep native editing keys", () => {
  const input = { tagName: "INPUT", isContentEditable: false } as unknown as HTMLElement;
  const content = { tagName: "DIV", isContentEditable: true } as unknown as HTMLElement;
  const event = (target: HTMLElement, key: string, mod = true, shift = false) =>
    ({ target, key, metaKey: mod, ctrlKey: false, shiftKey: shift, altKey: false }) as unknown as KeyboardEvent;
  for (const target of [input, content]) {
    expect(allowsEditableShortcut(event(target, "k"))).toBe(true);
    expect(allowsEditableShortcut(event(target, "s"))).toBe(true);
    expect(allowsEditableShortcut(event(target, "z"))).toBe(false);
    expect(allowsEditableShortcut(event(target, "a"))).toBe(false);
    expect(allowsEditableShortcut(event(target, "Delete", false))).toBe(false);
    expect(allowsEditableShortcut(event(target, "b", false))).toBe(false);
  }
});

test("save remains enabled for a clean open document and reserved disabled shortcuts are consumed", () => {
  const state = inputs();
  const list = new Map(registry(buildContext(state)).map((action) => [action.id, action]));
  expect(list.get("save")?.enabled).toBe(true);
  const preventDefault = mock();
  const event = { preventDefault } as unknown as KeyboardEvent;
  const reserved = { ...list.get("open")!, enabled: false };
  expect(runActionKey(reserved, parse("Mod+O"), event)).toBe(true);
  expect(preventDefault).toHaveBeenCalledTimes(1);
  expect(state.actions.save).not.toHaveBeenCalled();
});
