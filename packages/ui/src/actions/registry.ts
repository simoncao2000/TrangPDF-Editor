import type { ActionContext } from "./context";
import { editActions } from "./edit";
import { fileActions } from "./file";
import { pagesActions } from "./pages";
import { toolsActions } from "./tools";
import { viewActions } from "./view";

/**
 * @param ctx Current editor snapshot.
 * @returns All actions available in this mode, in menu order.
 */
export function registry(ctx: ActionContext) {
  return [...fileActions(ctx), ...editActions(ctx), ...viewActions(ctx), ...toolsActions(ctx), ...pagesActions(ctx)]
    .filter(({ when }) => !when || when === "editable" || when === ctx.mode)
    .map((action) => (action.when === "editable" && !ctx.editable ? { ...action, enabled: false } : action));
}
