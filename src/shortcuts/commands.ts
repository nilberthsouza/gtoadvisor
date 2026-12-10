export type CommandId =
  | "undo"
  | "redo"
  | "save"
  | "search"
  | "focusMode"
  | "close"
  | "confirm"
  | "navigate"
  | "select"
  | "clear"
  | "clearRange";

export interface Command {
  id: CommandId;
  keys: readonly string[];
  description: string;
  /** False until a screen handles it; the reference screen shows it as planned. */
  available: boolean;
  /** Also works while typing, because it does not clash with text editing. */
  inText?: boolean;
}

export const COMMANDS: readonly Command[] = [
  {
    id: "focusMode",
    keys: ["F"],
    description: "Toggle focus mode",
    available: true,
  },
  // Handled natively by Dialog and Tooltip.
  {
    id: "close",
    keys: ["Escape"],
    description: "Close dialog or tooltip",
    available: true,
  },
  { id: "undo", keys: ["Ctrl+Z"], description: "Undo", available: true },
  { id: "redo", keys: ["Ctrl+Shift+Z"], description: "Redo", available: true },
  {
    id: "save",
    keys: ["Ctrl+S"],
    description: "Save",
    available: true,
    inText: true,
  },
  {
    id: "search",
    keys: ["Ctrl+F"],
    description: "Search",
    available: true,
    inText: true,
  },
  {
    id: "confirm",
    keys: ["Enter"],
    description: "Confirm selection",
    available: true,
  },
  {
    id: "navigate",
    keys: ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"],
    description: "Navigate the range matrix",
    available: true,
  },
  {
    id: "select",
    keys: ["Space"],
    description: "Select hand",
    available: true,
  },
  {
    id: "clear",
    keys: ["Delete"],
    description: "Clear selection",
    available: true,
  },
  {
    id: "clearRange",
    keys: ["Ctrl+X"],
    description: "Clear selected range (asks first)",
    available: true,
  },
];
