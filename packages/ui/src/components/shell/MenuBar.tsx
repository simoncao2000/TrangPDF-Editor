import { label as keyLabel } from "../../actions/keys";
import { useActions } from "../../actions/use-actions";
import { MENUS } from "../../actions/action";
import { DropdownMenu } from "../primitives/DropdownMenu";

/**
 * The menu bar, VS Code style: File, Edit, View, Tools and Pages, each opening its commands
 * (from the shared command list) with icons and shortcuts. Commands that cannot run are shown
 * but disabled.
 * @returns The menu bar.
 */
export function MenuBar() {
  const commands = useActions();
  return (
    <nav aria-label="Menu" className="flex items-center">
      {MENUS.map((menu) => {
        const items = commands.filter((action) => action.menu === menu);
        return (
          <DropdownMenu
            key={menu}
            label={menu}
            triggerLabel={menu}
            kind="action"
            placement="below-start"
            widthClassName="w-68"
            triggerClassName="h-7 px-2 text-sm"
            renderTrigger={() => menu}
            entries={items.flatMap((action, index) => [
              ...(index && items[index - 1]?.group !== action.group ? ["separator" as const] : []),
              {
                value: action.id,
                label: action.title,
                icon: action.icon,
                shortcut: keyLabel(action.keys),
                disabled: !action.enabled,
              },
            ])}
            value={null}
            onSelect={(id) => items.find((action) => action.id === id)?.run()}
          />
        );
      })}
    </nav>
  );
}
