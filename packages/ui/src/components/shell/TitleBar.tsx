import { label as keyLabel } from "../../actions/keys";
import { useActions } from "../../actions/use-actions";
import { PanelLeft, PanelRight, Search } from "lucide-react";
import { useDocument } from "../../editor/hooks";
import { useLayout } from "../../state/layout-store";
import { IconButton } from "../primitives/IconButton";
import { Logo } from "../primitives/Logo";
import { ThemeMenu } from "../primitives/ThemeMenu";
import { MenuBar } from "./MenuBar";

/**
 * The top bar, VS Code style: the mark and the menus on the left, the command center in the
 * middle (opens the command palette), and on the right the sidebar toggles and the theme.
 * Opening and saving files live in the File menu.
 * @returns The title bar.
 */
export function TitleBar() {
  const commands = useActions();
  const find = commands.find((action) => action.id === "find");
  const toggle = commands.find((action) => action.id === "toggle-pages");
  const fileName = useDocument((state) => state.fileName);
  const { pagesOpen, propertiesOpen } = useLayout();
  const properties = commands.find((action) => action.id === "toggle-properties");

  return (
    <header className="grid min-h-11 grid-cols-[minmax(0,1fr)_minmax(12rem,26rem)_minmax(0,1fr)] items-center gap-3 border-b border-divider bg-toolbar px-3">
      <div className="flex min-w-0 items-center gap-2">
        <Logo />
        <MenuBar />
      </div>

      <button
        type="button"
        onClick={find?.run}
        className="flex h-7.5 min-w-0 items-center gap-2 rounded-sm bg-hover px-3 text-sm text-muted transition-colors hover:bg-pressed hover:text-ink focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none"
      >
        <Search className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{fileName ? `Search ${fileName}` : "Search or run a command"}</span>
        <kbd className="ml-auto shrink-0 font-mono text-2xs opacity-75">{keyLabel(find?.keys)}</kbd>
      </button>

      <div className="flex items-center justify-end gap-1">
        <IconButton
          icon={PanelLeft}
          label={pagesOpen ? `Hide Pages (${keyLabel(toggle?.keys)})` : `Show Pages (${keyLabel(toggle?.keys)})`}
          aria-pressed={pagesOpen}
          onClick={toggle?.run}
        />
        <IconButton
          icon={PanelRight}
          label={propertiesOpen ? "Hide Properties" : "Show Properties"}
          aria-pressed={propertiesOpen}
          onClick={properties?.run}
        />
        <ThemeMenu />
      </div>
    </header>
  );
}
