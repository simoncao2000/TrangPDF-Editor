import {
  createBrowserHistory,
  EditorApp,
  EditorProvider,
  EditorRouter,
  type EditorServices,
  useEditorServices,
  useFileError,
  useFileOpener,
} from "@pdf-editor/ui";
import { lazy, Suspense, useEffect, useRef } from "react";
import { handoff } from "./landing/handoff";

const arrival = new URLSearchParams(location.search);
const showViewportProbe = arrival.get("debug") === "viewport";
const ViewportProbe = lazy(() => import("./ViewportProbe"));
const ticket = arrival.get("open");
const history = createBrowserHistory();

/** @returns The landing handoff file. A missing ticket is reported as an unreadable file. */
async function readIncomingFile(): Promise<File> {
  const file = ticket && (await handoff(ticket));
  if (!file) throw new Error("The incoming file is no longer available.");
  return file;
}

/** @returns Nothing. Asks the user to pick the file again after a handoff failure. */
function showHandoffError(): void {
  useFileError.getState().set({ kind: "unreadable", fileName: null });
}

/** @returns The editor after initiating any landing-page handoff. */
function Editor() {
  const { openIncoming } = useFileOpener();
  const { workspace } = useEditorServices();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (ticket) {
      void openIncoming(readIncomingFile).catch(() => {
        if (!workspace.store.getState().activeId) showHandoffError();
      });
    } else if (arrival.get("pick") === "again") showHandoffError();
  }, [openIncoming, workspace]);
  return <EditorApp />;
}

/**
 * The web shell: provides the browser services to the shared editor UI.
 * @param props The services created using the bootstrapped engine.
 * @returns The editor.
 */
export default function App({ services }: { readonly services: EditorServices }) {
  return (
    <EditorProvider services={services}>
      <EditorRouter history={history}>
        <Editor />
        {showViewportProbe && (
          <Suspense fallback={null}>
            <ViewportProbe />
          </Suspense>
        )}
      </EditorRouter>
    </EditorProvider>
  );
}
