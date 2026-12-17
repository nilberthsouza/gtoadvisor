import {
  createEngineClient,
  type EngineClient,
  type EngineTransport,
} from "./client";
import { createTauriTransport } from "./tauri";

const unavailable: EngineTransport = {
  // eslint-disable-next-line require-yield
  async *run() {
    throw new Error("The solver runs only in the desktop app.");
  },
};

/** The engine through the desktop shell; outside it every run says it is unavailable. */
export const engineClient: EngineClient = createEngineClient(
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window
    ? createTauriTransport()
    : unavailable,
);
