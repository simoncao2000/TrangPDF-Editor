import { Plus, Trash2 } from "lucide-react";
import { useSignatures } from "../../state/signature-store";
import { SignatureTile } from "./SignatureTile";

/**
 * The signatures saved on this device, for the Sign tool: pick the one to place, remove one, or
 * create a new one.
 * @param props Whether to size the controls for touch.
 * @returns The list.
 */
export function SignatureList({ phone = false }: { readonly phone?: boolean } = {}) {
  const { signatures, currentId, temporary, remove, setDrawing } = useSignatures();
  return (
    <div className="grid gap-2">
      {(temporary ? [temporary, ...signatures] : signatures).map((signature) => (
        <div
          key={signature.id}
          className={`group relative grid gap-1 rounded-xs p-2 ring-1 ${phone ? "[&>button]:min-h-11" : ""} ${phone && signature !== temporary ? "pr-12" : ""} transition-colors duration-(--duration-press) ${
            !temporary && signature.id === currentId ? "bg-raised ring-action" : "ring-divider hover:bg-hover"
          }`}
        >
          <SignatureTile
            signature={signature}
            selected={temporary ? temporary === signature : signature.id === currentId}
          />
          {signature !== temporary && (
            <button
              type="button"
              aria-label="Remove this signature"
              title="Remove"
              onClick={() => remove(signature.id)}
              className={`absolute top-1 right-1 grid place-items-center rounded-xs text-muted hover:bg-hover hover:text-ink ${
                phone
                  ? "size-11"
                  : "size-6 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100"
              }`}
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      ))}
      <button
        type="button"
        onClick={() => setDrawing(true)}
        className={`flex ${phone ? "min-h-11" : "h-9"} items-center justify-center gap-1.5 rounded-xs border border-dashed border-line text-sm text-ink transition-colors duration-(--duration-press) hover:bg-hover`}
      >
        <Plus className="size-4" aria-hidden="true" />
        New signature
      </button>
    </div>
  );
}
