import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createShortcutManager, type Handlers, type ShortcutManager } from "./manager";

const ShortcutContext = createContext<ShortcutManager | null>(null);

export function ShortcutProvider({
  singleKeys,
  children,
}: {
  singleKeys: boolean;
  children: ReactNode;
}) {
  const enabled = useRef(singleKeys);
  const [manager] = useState(() => createShortcutManager(() => enabled.current));

  useEffect(() => {
    enabled.current = singleKeys;
  }, [singleKeys]);

  useEffect(() => {
    const listener = (event: KeyboardEvent) => void manager.handle(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [manager]);

  return <ShortcutContext value={manager}>{children}</ShortcutContext>;
}

/** Registers a shortcut context while mounted and `enabled`. Does nothing without a provider. */
export function useShortcuts(
  handlers: Handlers,
  { modal = false, enabled = true }: { modal?: boolean; enabled?: boolean } = {},
) {
  const manager = useContext(ShortcutContext);
  const latest = useRef(handlers);

  useEffect(() => {
    latest.current = handlers;
  });

  useEffect(() => {
    if (!manager || !enabled) return;
    return manager.push({ handlers: () => latest.current, modal });
  }, [manager, modal, enabled]);
}
