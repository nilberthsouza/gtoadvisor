import { useEffect, useId, useRef, type ReactNode } from "react";
import type { Handlers } from "../shortcuts/manager";
import { useShortcuts } from "../shortcuts/react";
import { Button } from "./Button";

interface Props {
  open: boolean;
  title: string;
  /** Called on Escape or Close. The owner closes the dialog by setting `open` to false. */
  onClose: () => void;
  /** Shortcuts of the dialog itself; those of the page behind are blocked. */
  shortcuts?: Handlers;
  children: ReactNode;
}

/** Native modal dialog: the browser traps focus and returns it to the opener. */
export function Dialog({ open, title, onClose, shortcuts = {}, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useShortcuts(shortcuts, { modal: true, enabled: open });

  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // A browser may close a dialog despite a cancelled `cancel` (repeated Escape).
      onClose={(event) => {
        if (open && !event.currentTarget.open) onClose();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      {children}
      <div className="dialog-actions">
        <Button onClick={onClose}>Close</Button>
      </div>
    </dialog>
  );
}
