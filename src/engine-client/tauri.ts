import { invoke as tauriInvoke } from "@tauri-apps/api/core";
import type { EngineTransport } from "./client";

type Invoke = (
  command: string,
  args?: Record<string, unknown>,
) => Promise<unknown>;

/**
 * Runs the engine as a child process through the desktop shell. The engine answers when it ends
 * (contract: messages are returned together until jobs arrive), so the lines come back as one batch.
 */
export function createTauriTransport(
  invoke: Invoke = tauriInvoke,
): EngineTransport {
  return {
    async *run(request) {
      const lines = await invoke("engine_run", { request });
      if (
        !Array.isArray(lines) ||
        !lines.every((line) => typeof line === "string")
      ) {
        throw new Error("Invalid engine output from the desktop shell");
      }
      yield* lines as string[];
    },
  };
}
