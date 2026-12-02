import { Info, LayoutGrid, ListChecks, MessageSquare, Search, Settings, Share2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useDocument, useEditorServices } from "../../editor/hooks";
import { useActions } from "../../actions/use-actions";
import { type Action } from "../../actions/action";
import { useTheme } from "../../state/theme-store";
import { useShowPalette } from "../../state/palette-store";
import { useOpenPanel, useViewMode } from "../../routing/hooks";
import { PhoneToolMenu, type PhoneMenuRow } from "./PhoneToolMenu";

const FILE_ACTIONS = ["export-pages", "import-pages"];

/**
 * Shows document tools and file commands.
 * @param props The menu anchor and whether the document contains form fields.
 * @returns The document menu card.
 */
export function PhoneDocumentMenu({ anchorId, hasFields }: { readonly anchorId: string; readonly hasFields: boolean }) {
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
  const [details, setDetails] = useState<"info" | "settings" | null>(null);
  const fileName = useDocument((state) => state.fileName);
  const commands = useActions();
  const { closePanel, openPanel } = useOpenPanel();
  const { mode, setMode } = useViewMode();
  const showPalette = useShowPalette();
  const theme = useTheme((state) => state.preference);
  const saveAs =
    commands.find((command) => command.id === "save-as") ??
    commands.find((command) => command.id === "save" && command.title === "Download");

  /** @param restoreFocus Whether to return focus to the key. @returns Nothing. */
  const dismiss = useCallback(
    (restoreFocus = true) => {
      if (restoreFocus) document.getElementById(anchorId)?.focus({ preventScroll: true });
      closePanel();
    },
    [anchorId, closePanel],
  );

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
      if (!controller.signal.aborted) dismiss();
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

  /** @param id A document row identifier. @returns Nothing. */
  function pick(id: string) {
    switch (id) {
      case "pages":
        document.getElementById(anchorId)?.focus({ preventScroll: true });
        closePanel(goToPages);
        break;
      case "search":
        closePanel(showPalette);
        break;
      case "comments":
        closePanel(showComments);
        break;
      case "fields":
        closePanel(showFields);
        break;
      case "share":
        void shareFile();
        break;
      case "info":
      case "settings":
        setDetails(details === id ? null : id);
        break;
      default: {
        const command = commands.find(
          /** @param entry An editor command. @returns Whether its ID matches. */ (entry) => entry.id === id,
        );
        if (command?.enabled) runCommand(command);
      }
    }
  }

  /** @returns Nothing. */
  function goToPages() {
    setMode(mode === "organize" ? "read" : "organize");
  }

  /** @returns Nothing. */
  function showComments() {
    openPanel("comments");
  }

  /** @returns Nothing. */
  function showFields() {
    openPanel("fields");
  }

  /** @param command The selected file or theme command. @returns Nothing. */
  function runCommand(command: Action) {
    // Run picker commands in the tap event so they retain browser user activation.
    if (command.id === "save-as" || command.id === "save" || command.id === "import-pages") {
      dismiss();
      command.run();
    } else {
      document.getElementById(anchorId)?.focus({ preventScroll: true });
      closePanel(command.run);
    }
  }

  /** @param command The editor action. @param label The visible name. @returns Its menu row. */
  function actionRows(command?: Action, label?: string): PhoneMenuRow[] {
    if (!command) return [];
    return [{ id: command.id, icon: command.icon, label: label ?? command.title, disabled: !command.enabled }];
  }

  /** @param id The command identifier. @returns A row for the command when available. */
  function fileRows(id: string) {
    return actionRows(
      commands.find(
        /** @param command An editor command. @returns Whether its ID matches. */ (command) => command.id === id,
      ),
      id === "export-pages" ? "Export…" : undefined,
    );
  }

  /** @param command An editor action. @returns Its row when it sets the theme. */
  function themeRows(command: Action) {
    if (!command.id.startsWith("theme-")) return [];
    return [
      {
        id: command.id,
        icon: command.icon,
        label: command.title.slice(7),
        disabled: !command.enabled,
        checked: command.id === `theme-${theme}`,
      },
    ];
  }

  const rows: PhoneMenuRow[] = [
    { id: "pages", label: "Pages", icon: LayoutGrid, checked: mode === "organize" },
    { id: "search", label: "Search", icon: Search },
    { id: "comments", label: "Comments", icon: MessageSquare },
    ...(hasFields ? [{ id: "fields", label: "Fields", icon: ListChecks }] : []),
    ...fileRows("open"),
    ...actionRows(saveAs, "Save as…"),
    ...FILE_ACTIONS.flatMap(fileRows),
    {
      id: "share",
      label: sharing ? "Preparing PDF…" : "Share…",
      icon: Share2,
      disabled: !navigator.share || !navigator.canShare || !saveAs?.enabled || sharing,
      detail: shareMessage && (
        <p role="status" className="px-2 text-sm text-muted">
          {shareMessage}
        </p>
      ),
    },
    {
      id: "info",
      label: "Document info",
      icon: Info,
      expanded: details === "info",
      detail: details === "info" && (
        <p className="px-2 pb-2 text-sm text-muted">
          {fileName} · {pageCount} {pageCount === 1 ? "page" : "pages"}
        </p>
      ),
    },
    { id: "settings", label: "Settings", icon: Settings, expanded: details === "settings" },
    ...(details === "settings" ? commands.flatMap(themeRows) : []),
    ...fileRows("close"),
  ];

  return (
    <PhoneToolMenu
      label="Document menu"
      anchorId={anchorId}
      alignEnd
      below
      roomy
      restoreOnOutsideTap
      rows={rows}
      onPick={pick}
      onDismiss={dismiss}
    />
  );
}
