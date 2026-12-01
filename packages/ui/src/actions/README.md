# Editor actions

An action gives an editor operation a stable ID, a title and a function to run.
Has a name → action. Interaction → local. Opening a file belongs here. Nudging or
deleting a selected mark belongs with the annotation. Text fields own their typing and undo.

```text
stores → context → area functions → action list
                                       ↓
                    MenuBar / palette / phone / key binder
                                       ↓
                               run → session → engine
```

Add a row to the appropriate area function. For example, a first-page command in
`pages.ts` could use the existing viewer service and icon.

```ts
{ id: "first-page", title: "First page", menu: "Pages", group: 2, icon: ChevronUp,
  enabled: open && viewer.currentPage > 0, run: () => viewer.goToPage(0) },
```

The row's position determines menu order. Omit `menu` for a palette-only command.
Use `when` to restrict an action to read or organize mode, or `editable` to require
a writable document. Set `enabled` from the current context. Disabled menu rows
stay visible and their shortcuts leave the browser default alone.
Add `keys: parse("Mod+Shift+Z")` for a primary shortcut. Put other bindings in
`aliases`. The same key data drives matching and platform-specific labels.

Exercise the area with a plain context in `registry.test.ts`. Run
`bun test packages/ui/src/actions` from the repository root. Update the menu
fixture only for an intentional change to menu wording or order.
