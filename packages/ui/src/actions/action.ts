import type { LucideIcon } from "lucide-react";
import type { Keys } from "./keys";

/** Menu bar order. */
export const MENUS = ["File", "Edit", "View", "Tools", "Pages"] as const;
/** A menu in the editor. */
export type MenuName = (typeof MENUS)[number];

/** A named operation bound to the current editor context. */
export interface Action {
  id: string;
  title: string;
  icon: LucideIcon;
  keys?: Keys;
  aliases?: Keys[];
  /** Reserve matching key presses even when the action is disabled. */
  reserve?: boolean;
  menu?: MenuName;
  group: number;
  when?: "editable" | "organize" | "read";
  enabled: boolean;
  run(): void;
}
