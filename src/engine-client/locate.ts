import { invoke } from "@tauri-apps/api/core";

/** Where the desktop shell found the engine; null when it found none, and outside the desktop. */
export type LocateEngine = () => Promise<string | null>;

export const locateEngine: LocateEngine = async () => {
  if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) return null;
  const path = await invoke("engine_locate");
  return typeof path === "string" ? path : null;
};
