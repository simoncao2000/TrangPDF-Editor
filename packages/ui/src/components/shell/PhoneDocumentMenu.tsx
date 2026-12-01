import { ChevronRight, Info, LayoutGrid, ListChecks, MessageSquare, Search, Settings, Share2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useDocument, useEditorServices } from "../../editor/hooks";
import { useActions } from "../../actions/use-actions";
import { type Action } from "../../actions/action";
import { useShowPalette } from "../../state/palette-store";
import { useOpenPanel, useViewMode } from "../../routing/hooks";
import { Sheet } from "../primitives/Sheet";

const FILE_ACTIONS = ["export-pages", "import-pages"];

/**
 * Shows document tools and file commands.
 * @param props Whether the document contains form fields.
 * @returns The document menu sheet.
 */
export function PhoneDocumentMenu({ hasFields }: { readonly hasFields: boolean }) {
  const { session } = useEditorServices();
  const shareRequest = useRef<AbortController | null>(null);
  const [sharing, setSharing] = useState(false);
  const [prepared, setPrepared] = useState<File | null>(null);
  const [shareMessage, setShareMessage] = useState("");
  useEffect(() => {
    /** @returns Nothing. */
    function cancelShare() {
      shareRequest.current?.abort();
      shareRequest.current = null;
    }
    return cancelShare;
  }, []);
  const pageCount = useDocument((state) => state.pages.length);
  const fileName = useDocument((state) => state.fileName);
  const commands = useActions();
  const { closePanel, openPanel } = useOpenPanel();
  const { mode, setMode } = useViewMode();
  const showPalette = useShowPalette();
  const openFile = commands.find((command) => command.id === "open");
  const tiles = [
    {
      label: "Pages",
      icon: LayoutGrid,
      pressed: mode === "organize",
      run: () => {
        closePanel(() => setMode(mode === "organize" ? "read" : "organize"));
      },
    },
    { label: "Search", icon: Search, run: () => closePanel(() => showPalette()) },
    { label: "Comments", icon: MessageSquare, run: () => closePanel(() => openPanel("comments")) },
    ...(hasFields ? [{ label: "Fields", icon: ListChecks, run: () => closePanel(() => openPanel("fields")) }] : []),
  ];
  const fileActions = FILE_ACTIONS.map((id) => commands.find((command) => command.id === id));
  const saveAs =
    commands.find((command) => command.id === "save-as") ??
    commands.find((command) => command.id === "save" && command.title === "Download");
  const closeFile = commands.find((command) => command.id === "close");

  /**
   * Shares a copy of the PDF through the operating system, leaving the document's save state intact.
   * @returns Nothing.
   */
  async function shareFile() {
    if (shareRequest.current || !navigator.share || !navigator.canShare) return;
    const controller = new AbortController();
    shareRequest.current = controller;
    setSharing(true);
    setShareMessage("");
    try {
      const file =
        prepared ??
        new File([await session.buildPdf()], fileName ?? "Document.pdf", {
          type: "application/pdf",
        });
      controller.signal.throwIfAborted();
      if (!navigator.canShare({ files: [file] })) {
        setShareMessage("This browser cannot share PDF files.");
        return;
      }
      setPrepared(file);
      await navigator.share({ files: [file] });
      if (!controller.signal.aborted) closePanel();
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof DOMException && error.name === "AbortError") return;
      setShareMessage(
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "Tap Share again to send the prepared PDF."
          : "The PDF could not be shared.",
      );
    } finally {
      if (!controller.signal.aborted) {
        shareRequest.current = null;
        setSharing(false);
      }
    }
  }

  return (
    <Sheet title={fileName ?? "Document menu"} closeLabel="Close document menu" onDismiss={closePanel}>
      <div className="mb-3 grid grid-cols-2 gap-2 border-b border-divider pb-3">
        {tiles.map(({ label, icon: Icon, pressed, run }) => (
          <button
            key={label}
            type="button"
            aria-pressed={pressed}
            onClick={run}
            className="grid min-h-18 min-w-11 content-center justify-items-start gap-1 rounded-md bg-hover px-3 text-sm font-semibold aria-pressed:bg-pressed"
          >
            <Icon className="size-5 text-muted" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      <div className="grid gap-0.5">
        {openFile && <MoreAction command={openFile} onClose={closePanel} />}
        {saveAs && <MoreAction command={saveAs} label="Save as…" onClose={closePanel} />}
        {fileActions.map(
          (command) =>
            command && (
              <MoreAction
                key={command.id}
                command={command}
                label={command.id === "export-pages" ? "Export…" : undefined}
                onClose={closePanel}
              />
            ),
        )}
        <button
          type="button"
          onClick={() => void shareFile()}
          disabled={!navigator.share || !navigator.canShare || !saveAs?.enabled || sharing}
          className="flex min-h-11 items-center gap-3 rounded-xs px-3 text-sm active:bg-hover disabled:text-disabled"
        >
          <Share2 className="size-4.5 shrink-0" aria-hidden="true" />
          {sharing ? "Preparing PDF…" : "Share…"}
        </button>
        {shareMessage && (
          <p role="status" className="px-3 text-sm text-muted">
            {shareMessage}
          </p>
        )}
        <details className="group border-t border-divider">
          <summary className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xs px-3 text-sm active:bg-hover [&::-webkit-details-marker]:hidden">
            <Info className="size-4.5 shrink-0" aria-hidden="true" />
            Document info
          </summary>
          <p className="px-3 pb-2 text-sm text-muted">
            {pageCount} {pageCount === 1 ? "page" : "pages"}
          </p>
        </details>
        <details className="group border-t border-divider">
          <summary className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xs px-3 text-sm active:bg-hover [&::-webkit-details-marker]:hidden">
            <Settings className="size-4.5 shrink-0" aria-hidden="true" />
            Settings
            <ChevronRight
              aria-hidden="true"
              className="ml-auto size-4 transition-transform duration-[180ms] ease-(--curve-out) group-open:rotate-90"
            />
          </summary>
          <p className="px-3 text-xs text-muted">Theme</p>
          {commands
            .filter(({ id }) => id.startsWith("theme-"))
            .map((command) => (
              <MoreAction key={command.id} command={command} label={command.title.slice(7)} onClose={closePanel} />
            ))}
        </details>
        {closeFile && <MoreAction command={closeFile} onClose={closePanel} />}
      </div>
    </Sheet>
  );
}

interface MoreActionProps {
  readonly command: Action;
  readonly label?: string;
  onClose(after?: () => void): void;
}

/**
 * Dismisses the menu and runs an existing editor command.
 * @param props The command, optional visible label and dismiss handler.
 * @returns The action button.
 */
function MoreAction({ command, label, onClose }: MoreActionProps) {
  /**
   * Runs picker commands in the tap event so they retain browser user activation.
   * @returns Nothing.
   */
  function run() {
    if (command.id === "save-as" || command.id === "save" || command.id === "import-pages") {
      onClose();
      command.run();
    } else {
      onClose(command.run);
    }
  }

  return (
    <button
      type="button"
      disabled={!command.enabled}
      onClick={run}
      className="flex min-h-11 w-full items-center gap-3 rounded-sm px-3 text-left text-sm active:bg-hover disabled:text-disabled"
    >
      <command.icon className="size-4.5 shrink-0" aria-hidden="true" />
      {label ?? command.title}
    </button>
  );
}
