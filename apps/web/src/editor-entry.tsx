import type { EngineClient } from "@pdf-editor/core/engine-client";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { createWebServices } from "./services";

/** @param engine The engine already started by the bootstrap. @returns Nothing. */
export function mountEditor(engine: EngineClient): void {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App services={createWebServices(engine)} />
    </StrictMode>,
  );
}
