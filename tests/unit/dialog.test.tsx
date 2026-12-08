import { fireEvent, render, screen } from "@testing-library/react";
import { StrictMode, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Dialog } from "../../src/components/Dialog";
import { ShortcutProvider, useShortcuts } from "../../src/shortcuts/react";

function Example({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <Dialog
        open={open}
        title="Delete drill"
        onClose={() => {
          onClose();
          setOpen(false);
        }}
      >
        <p>This cannot be undone.</p>
      </Dialog>
    </>
  );
}

function openExample() {
  const onClose = vi.fn();
  render(
    <StrictMode>
      <Example onClose={onClose} />
    </StrictMode>,
  );
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Open" }));
  return onClose;
}

describe("Dialog", () => {
  it("opens as a dialog named by its title", () => {
    const onClose = openExample();
    expect(screen.getByRole("dialog", { name: "Delete drill" })).toHaveTextContent("undone");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("opens modally", () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, "showModal");
    openExample();
    expect(showModal).toHaveBeenCalled();
    showModal.mockRestore();
  });

  it("closes with its Close button, once", () => {
    const onClose = openExample();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("asks the owner to close on Escape instead of closing by itself", () => {
    const onClose = openExample();
    const cancel = new Event("cancel", { cancelable: true });
    fireEvent(screen.getByRole("dialog"), cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("tells the owner when the browser closes it anyway", () => {
    const onClose = openExample();
    const dialog = screen.getByRole<HTMLDialogElement>("dialog");
    dialog.open = false;
    fireEvent(dialog, new Event("close"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("blocks the shortcuts of the page behind it", () => {
    const toggle = vi.fn();
    function Page({ open }: { open: boolean }) {
      useShortcuts({ focusMode: toggle });
      return (
        <Dialog open={open} title="Rename" onClose={() => {}}>
          <p>Text</p>
        </Dialog>
      );
    }
    const view = (open: boolean) => (
      <ShortcutProvider singleKeys>
        <Page open={open} />
      </ShortcutProvider>
    );
    const { rerender } = render(view(true));
    fireEvent.keyDown(document.body, { key: "f" });
    expect(toggle).not.toHaveBeenCalled();
    rerender(view(false));
    fireEvent.keyDown(document.body, { key: "f" });
    expect(toggle).toHaveBeenCalledOnce();
  });

  it("runs its own shortcuts while open", () => {
    const save = vi.fn();
    render(
      <ShortcutProvider singleKeys>
        <Dialog open title="Rename" onClose={() => {}} shortcuts={{ save }}>
          <p>Text</p>
        </Dialog>
      </ShortcutProvider>,
    );
    fireEvent.keyDown(document.body, { key: "s", ctrlKey: true });
    expect(save).toHaveBeenCalledOnce();
  });
});
