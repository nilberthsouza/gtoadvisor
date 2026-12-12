# Accessibility

Target: WCAG 2.2 AA for desktop use.
- Every action reachable by keyboard; logical tab order; visible focus; no traps.
- Semantic elements first, ARIA only where needed; status changes are announced.
- The range matrix is a grid with arrow-key navigation and spoken hand, actions and frequencies.
- Shortcuts go through one manager (src/shortcuts), are context-sensitive and never override
  text editing in inputs. Enter and Space are left to focused buttons and links.
- Contexts form a stack: the newest wins, and an open dialog blocks the page behind it.
- Single-key shortcuts can be turned off in Settings (WCAG 2.1.4). The preference is kept in the
  webview's local storage until settings are stored in SQLite.
- New shortcuts are declared in src/shortcuts/commands.ts and registered with `useShortcuts`.

| Shortcut | Action |
|---|---|
| Ctrl+Z / Ctrl+Shift+Z | Undo / redo (Range Builder) |
| Ctrl+S, Ctrl+F | Save, search |
| F | Focus mode |
| Escape, Enter | Close, confirm |
| Arrows, Space | Navigate matrix, select hand |
| Shift+arrows, then Enter or Space | Range Builder: choose a rectangle of hands and paint it (Escape cancels); dragging with the pointer does the same |
| Delete | Clear selection (Study); erase the focused hand (Range Builder) |
| Ctrl+X | Clear selected range (confirmation) |

A "Skip to content" link is the first tab stop.

Automated checks: axe-core in tests. jsdom cannot check contrast, so token pairs are computed in
tests/unit/tokens.test.ts and the rest is reviewed in the running app.

Range Builder: axe runs in tests with the painted/locked state, the save, export and load dialogs, and the evaluation panel open (no violations). A screen reader and keyboard-only pass in the desktop app is still to be done by the owner (issue 8).
