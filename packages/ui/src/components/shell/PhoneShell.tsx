import { useDocument } from "../../editor/hooks";
import { useOpenPanel, useViewMode } from "../../routing/hooks";
import { useViewer } from "../../state/viewer-store";
import { CommentsPanel } from "../comments/CommentsPanel";
import { useDocumentThreads } from "../comments/use-document-threads";
import { fieldProgress } from "../forms/field-progress";
import { FieldsPanel } from "../forms/FieldsPanel";
import { useDocumentFields, type DocumentField } from "../forms/use-document-fields";
import { useFieldNavigation } from "../forms/use-field-navigation";
import { OrganizeView } from "../organize/OrganizeView";
import { Sheet } from "../primitives/Sheet";
import { useHasTextDraft } from "../text-format/use-text-style";
import { PageViewport } from "../viewer/PageViewport";
import { FilesSheet } from "./phone/FilesSheet";
import { PhoneDocumentMenu } from "./PhoneDocumentMenu";
import { PhoneTopBar } from "./phone/PhoneTopBar";
import { PhoneTools } from "./PhoneTools";

/**
 * Shows the phone editor, floating tools and URL-backed panels.
 * @returns The phone layout.
 */
export function PhoneShell() {
  const status = useDocument((state) => state.status);
  const fileName = useDocument((state) => state.fileName);
  const pageCount = useDocument((state) => state.pages.length);
  const hasDraft = useHasTextDraft();
  const currentPage = useViewer((state) => state.currentPage);
  const { mode, setMode } = useViewMode();
  const { panel, closePanel } = useOpenPanel();
  const { threads, count, message: commentMessage } = useDocumentThreads(panel === "comments");
  const { fields, message: fieldMessage } = useDocumentFields(panel === "fields" || panel === "more");
  const progress = fieldProgress(fields);
  const { open } = useFieldNavigation();
  const ready = status === "clean" || status === "dirty" || status === "saving";

  /**
   * Returns to the document before navigating to a field.
   * @param field The field to visit.
   * @returns Nothing.
   */
  function visitField(field: DocumentField) {
    closePanel(() => {
      setMode("read");
      open(field);
    });
  }

  return (
    <>
      <PhoneTopBar />
      <div className="relative grid min-h-0 min-w-0 bg-canvas">
        {ready && mode === "organize" ? (
          <OrganizeView narrow />
        ) : ready ? (
          <PageViewport narrow />
        ) : (
          <p className="grid place-items-center font-hand text-xl text-muted">Opening {fileName}…</p>
        )}
        {ready && mode !== "organize" && !hasDraft && pageCount > 0 && (
          <span
            aria-label={`Page ${currentPage + 1} of ${pageCount}`}
            className="pointer-events-none absolute top-3 right-3 z-2 rounded-pill bg-raised/92 px-2.5 py-1 text-xs leading-[1.3] text-muted tabular-nums shadow-1 ring-1 ring-line"
          >
            {currentPage + 1} / {pageCount}
          </span>
        )}
        {ready && <PhoneTools />}
      </div>

      {panel === "files" && <FilesSheet onClose={closePanel} />}
      {panel === "more" && <PhoneDocumentMenu hasFields={fields.length > 0} />}
      {panel === "comments" && (
        <Sheet title={count === 0 ? "Comments" : `Comments · ${count}`} onDismiss={closePanel}>
          {commentMessage ? <p role="status">{commentMessage}</p> : <CommentsPanel threads={threads} />}
        </Sheet>
      )}
      {panel === "fields" && (
        <Sheet
          title="Fields"
          meta={fieldMessage ? undefined : `${progress.done} of ${progress.total} done`}
          onDismiss={closePanel}
        >
          {fieldMessage ? (
            <p role="status">{fieldMessage}</p>
          ) : (
            <FieldsPanel fields={fields} validate={false} headingHidden onOpenField={visitField} />
          )}
        </Sheet>
      )}
    </>
  );
}
