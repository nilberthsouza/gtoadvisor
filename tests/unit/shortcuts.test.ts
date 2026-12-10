import { afterEach, describe, expect, it, vi } from "vitest";
import { COMMANDS } from "../../src/shortcuts/commands";
import { createShortcutManager, type ShortcutManager } from "../../src/shortcuts/manager";

function press(
  manager: ShortcutManager,
  init: KeyboardEventInit,
  target: HTMLElement = document.body,
) {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  const listener = (e: Event) => void manager.handle(e as KeyboardEvent);
  target.addEventListener("keydown", listener);
  target.dispatchEvent(event);
  target.removeEventListener("keydown", listener);
  return event.defaultPrevented;
}

function element(html: string): HTMLElement {
  document.body.innerHTML = html;
  return document.body.firstElementChild as HTMLElement;
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("shortcut commands", () => {
  it("define the initial shortcuts of the specification, each once", () => {
    const keys = COMMANDS.flatMap((c) => c.keys);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(
      expect.arrayContaining([
        "Ctrl+Z",
        "Ctrl+Shift+Z",
        "Ctrl+S",
        "Ctrl+F",
        "F",
        "Escape",
        "Enter",
        "ArrowUp",
        "Space",
        "Delete",
        "Ctrl+X",
      ]),
    );
  });
});

describe("shortcut manager", () => {
  it.each<[KeyboardEventInit, string]>([
    [{ key: "z", ctrlKey: true }, "undo"],
    [{ key: "Z", ctrlKey: true, shiftKey: true }, "redo"],
    [{ key: "z", metaKey: true }, "undo"],
    [{ key: "f" }, "focusMode"],
    [{ key: "F" }, "focusMode"], // Caps Lock
    [{ key: " " }, "select"],
  ])("maps %o to %s and prevents the default", (init, id) => {
    const manager = createShortcutManager();
    const handler = vi.fn();
    manager.push({ handlers: () => ({ [id]: handler }) });
    expect(press(manager, init)).toBe(true);
    expect(handler).toHaveBeenCalledOnce();
  });

  it("leaves keys without a handler to the browser", () => {
    const manager = createShortcutManager();
    expect(press(manager, { key: "s", ctrlKey: true })).toBe(false);
    expect(press(manager, { key: "q" })).toBe(false);
  });

  it.each([
    "<input />",
    "<textarea></textarea>",
    "<select></select>",
    "<div contenteditable></div>",
  ])("does not override text editing in %s", (html) => {
    const manager = createShortcutManager();
    const handler = vi.fn();
    manager.push({
      handlers: () => ({
        undo: handler,
        focusMode: handler,
        clear: handler,
        save: handler,
      }),
    });
    const target = element(html);
    press(manager, { key: "z", ctrlKey: true }, target);
    press(manager, { key: "f" }, target);
    press(manager, { key: "Delete" }, target);
    expect(handler).not.toHaveBeenCalled();
    press(manager, { key: "s", ctrlKey: true }, target); // save does not edit text
    expect(handler).toHaveBeenCalledOnce();
  });

  it("leaves Enter and Space to buttons and links", () => {
    const manager = createShortcutManager();
    const handler = vi.fn();
    manager.push({ handlers: () => ({ confirm: handler, select: handler }) });
    for (const html of ["<button></button>", '<a href="#x">x</a>']) {
      const target = element(html);
      press(manager, { key: "Enter" }, target);
      press(manager, { key: " " }, target);
    }
    expect(handler).not.toHaveBeenCalled();
  });

  it("gives the newest context priority and falls back below it", () => {
    const manager = createShortcutManager();
    const low = vi.fn();
    const high = vi.fn();
    manager.push({ handlers: () => ({ save: low, search: low }) });
    const pop = manager.push({ handlers: () => ({ save: high }) });
    press(manager, { key: "s", ctrlKey: true });
    press(manager, { key: "f", ctrlKey: true });
    expect([high.mock.calls.length, low.mock.calls.length]).toEqual([1, 1]);
    pop();
    press(manager, { key: "s", ctrlKey: true });
    expect(low).toHaveBeenCalledTimes(2);
  });

  it("lets a modal context block everything below", () => {
    const manager = createShortcutManager();
    const handler = vi.fn();
    manager.push({ handlers: () => ({ focusMode: handler }) });
    manager.push({ handlers: () => ({}), modal: true });
    expect(press(manager, { key: "f" })).toBe(false);
    expect(handler).not.toHaveBeenCalled();
  });

  it("keeps a modal context above contexts registered after it", () => {
    const manager = createShortcutManager();
    const page = vi.fn();
    const dialog = vi.fn();
    manager.push({ handlers: () => ({ save: dialog }), modal: true });
    manager.push({ handlers: () => ({ save: page, search: page }) });
    press(manager, { key: "s", ctrlKey: true });
    press(manager, { key: "f", ctrlKey: true });
    expect([dialog.mock.calls.length, page.mock.calls.length]).toEqual([1, 0]);
  });

  it("can turn single character shortcuts off (WCAG 2.1.4)", () => {
    let enabled = false;
    const manager = createShortcutManager(() => enabled);
    const handler = vi.fn();
    manager.push({ handlers: () => ({ focusMode: handler, save: handler }) });
    press(manager, { key: "f" });
    expect(handler).not.toHaveBeenCalled();
    press(manager, { key: "s", ctrlKey: true });
    enabled = true;
    press(manager, { key: "f" });
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
