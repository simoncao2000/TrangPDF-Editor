import { Move, RectangleHorizontal } from "lucide-react";
import type { Action } from "./action";
import type { ActionContext } from "./context";
import { ALL_TOOLS } from "../editor/tool-catalog";

/** @param ctx Current editor snapshot. @returns Tool actions in menu order. */
export function toolsActions(ctx: ActionContext): Action[] {
  const { layout, editable: open } = ctx;
  return [
    ...ALL_TOOLS.map(({ tool, label, keys, icon, group }) => ({
      id: `tool-${tool}`,
      title: label,
      menu: "Tools" as const,
      group,
      icon,
      keys,
      when: "editable" as const,
      enabled: open,
      run: () => {
        ctx.setMode("read");
        ctx.setTool(tool);
      },
    })),
    {
      id: "turn-tools",
      title: layout.toolOrientation === "vertical" ? "Turn tools flat" : "Turn tools upright",
      menu: "Tools",
      group: 3,
      icon: RectangleHorizontal,
      enabled: true,
      run: layout.turnTools,
    },
    {
      id: "reset-tools",
      title: "Put tools back",
      menu: "Tools",
      group: 3,
      icon: Move,
      enabled: layout.toolPosition !== null || layout.toolOrientation !== "vertical",
      run: layout.resetTools,
    },
    {
      id: "select-tool",
      title: "Return to Select",
      group: 0,
      icon: Move,
      when: "read",
      keys: { key: "Escape" },
      enabled: open,
      run: () => ctx.setTool("select"),
    },
  ];
}
