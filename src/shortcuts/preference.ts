import { useState } from "react";

// A device preference. It moves to the SQLite settings table with the settings storage.
const KEY = "gtoadvisor.singleKeyShortcuts";

export function useSingleKeyPreference(): [boolean, (enabled: boolean) => void] {
  const [enabled, setEnabled] = useState(() => localStorage.getItem(KEY) !== "off");
  const update = (next: boolean) => {
    localStorage.setItem(KEY, next ? "on" : "off");
    setEnabled(next);
  };
  return [enabled, update];
}
