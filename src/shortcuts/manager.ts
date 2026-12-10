import { COMMANDS, type CommandId } from "./commands";

export type Handlers = Partial<Record<CommandId, () => void>>;

export interface Layer {
  handlers: () => Handlers;
  /** Shortcuts do not reach the layers below. */
  modal?: boolean;
}

export interface ShortcutManager {
  /**
   * Adds a context and returns the function that removes it. The newest wins; modal contexts
   * stay above non-modal ones.
   */
  push: (layer: Layer) => () => void;
  handle: (event: KeyboardEvent) => boolean;
}

function combo(event: KeyboardEvent): string {
  const key =
    event.key === " " ? "Space" : event.key.length === 1 ? event.key.toUpperCase() : event.key;
  return [
    (event.ctrlKey || event.metaKey) && "Ctrl",
    event.altKey && "Alt",
    event.shiftKey && "Shift",
    key,
  ]
    .filter(Boolean)
    .join("+");
}

// Checkboxes and radios take no text, so they must not block shortcuts such as Ctrl+Z.
const EDITABLE =
  "input:not([type='checkbox']):not([type='radio']), textarea, select, " +
  "[contenteditable]:not([contenteditable='false'])";
const ACTIVATABLE = "button, a[href], summary";

export function createShortcutManager(singleKeys: () => boolean = () => true): ShortcutManager {
  const layers: Layer[] = [];

  return {
    push(layer) {
      // Page contexts stay under open dialogs, whatever order they register in.
      const firstModal = layer.modal ? -1 : layers.findIndex((l) => l.modal);
      layers.splice(firstModal < 0 ? layers.length : firstModal, 0, layer);
      return () => {
        const index = layers.indexOf(layer);
        if (index >= 0) layers.splice(index, 1);
      };
    },

    handle(event) {
      if (event.defaultPrevented || event.isComposing) return false;
      const pressed = combo(event);
      const command = COMMANDS.find((c) => c.keys.includes(pressed));
      if (!command) return false;
      if (pressed.length === 1 && !singleKeys()) return false;
      const target = event.target instanceof Element ? event.target : null;
      if (!command.inText && target?.closest(EDITABLE)) return false;
      if ((pressed === "Enter" || pressed === "Space") && target?.closest(ACTIVATABLE)) {
        return false;
      }

      for (let i = layers.length - 1; i >= 0; i--) {
        const layer = layers[i]!;
        const handler = layer.handlers()[command.id];
        if (handler) {
          event.preventDefault();
          handler();
          return true;
        }
        if (layer.modal) break;
      }
      return false;
    },
  };
}
