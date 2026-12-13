import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { MATRIX, type HandClass } from "../../core/ranges/hands";
import { summarizeHand, type Strategy } from "../../core/ranges/strategy";
import { actionLabel, actionLetter, percent, segments, taken } from "./actions";

interface Props {
  /** Accessible name, to tell two matrices apart. */
  label?: string;
  strategy: Strategy;
  selected: HandClass | null;
  onSelect: (hand: HandClass | null) => void;
  /** Builder only: how many of a hand's combos are locked. */
  locks?: (hand: HandClass) => "none" | "some" | "all";
  /** Builder only: Delete acts on the focused hand instead of clearing the selection. */
  onDelete?: (hand: HandClass) => void;
  /**
   * Builder only: a rectangle of hands chosen by dragging, or with Shift+arrows and then Enter or
   * Space. Without it the matrix selects one hand at a time.
   */
  onSelectMany?: (hands: HandClass[]) => void;
}

type Cell = [number, number];

/** Every hand in the rectangle between two cells, row by row. */
function rectangle([r1, c1]: Cell, [r2, c2]: Cell): HandClass[] {
  const hands: HandClass[] = [];
  for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
    for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) hands.push(MATRIX[r]![c]!);
  }
  return hands;
}

const LAST = MATRIX.length - 1;
const clamp = (index: number) => Math.min(LAST, Math.max(0, index));

/** ARIA grid: one tab stop, arrows move, Space or Enter select, Delete clears. */
export function RangeMatrix(props: Props) {
  const { label = "Range matrix", strategy, selected } = props;
  const { onSelect, locks, onDelete, onSelectMany } = props;
  const [[row, column], setActive] = useState<Cell>([0, 0]);
  // The rectangle being chosen: from where it started to where it reaches now.
  const [pending, setPending] = useState<{ from: Cell; to: Cell } | null>(null);
  const dragging = useRef(false);
  const swallowClick = useRef(false);
  const pendingRef = useRef(pending);
  pendingRef.current = pending;
  const finish = useRef<(hands: HandClass[]) => void>(() => {});
  finish.current = (hands) => onSelectMany?.(hands);

  useEffect(() => {
    const release = () => {
      if (!dragging.current) return;
      dragging.current = false;
      const range = pendingRef.current;
      setPending(null);
      if (range && (range.from[0] !== range.to[0] || range.from[1] !== range.to[1])) {
        swallowClick.current = true;
        finish.current(rectangle(range.from, range.to));
      }
    };
    document.addEventListener("pointerup", release);
    return () => document.removeEventListener("pointerup", release);
  }, []);

  const inPending = (r: number, c: number) =>
    pending !== null &&
    r >= Math.min(pending.from[0], pending.to[0]) &&
    r <= Math.max(pending.from[0], pending.to[0]) &&
    c >= Math.min(pending.from[1], pending.to[1]) &&
    c <= Math.max(pending.from[1], pending.to[1]);
  const cells = useRef(new Map<HandClass, HTMLTableCellElement>());

  const onKeyDown = (event: KeyboardEvent, hand: HandClass) => {
    if (event.altKey || event.metaKey) return;
    const ends = event.ctrlKey;
    const moves: Record<string, [number, number]> = {
      ArrowUp: [row - 1, column],
      ArrowDown: [row + 1, column],
      ArrowLeft: [row, column - 1],
      ArrowRight: [row, column + 1],
      Home: [ends ? 0 : row, 0],
      End: [ends ? LAST : row, LAST],
    };
    const move = moves[event.key];
    if (move && (!ends || event.key === "Home" || event.key === "End")) {
      event.preventDefault();
      const [nextRow, nextColumn] = [clamp(move[0]), clamp(move[1])];
      if (event.shiftKey && onSelectMany && event.key.startsWith("Arrow")) {
        setPending({ from: pending?.from ?? [row, column], to: [nextRow, nextColumn] });
      } else {
        setPending(null);
      }
      setActive([nextRow, nextColumn]);
      cells.current.get(MATRIX[nextRow]![nextColumn]!)?.focus();
    } else if (!ends && (event.key === " " || event.key === "Enter")) {
      event.preventDefault();
      if (pending && onSelectMany) {
        setPending(null);
        onSelectMany(rectangle(pending.from, pending.to));
      } else {
        onSelect(hand);
      }
    } else if (event.key === "Escape" && pending) {
      event.preventDefault();
      event.stopPropagation();
      setPending(null);
    } else if (!ends && event.key === "Delete") {
      event.preventDefault();
      if (onDelete) onDelete(hand);
      else onSelect(null);
    }
  };

  return (
    <table role="grid" aria-label={label} className="matrix">
      <tbody>
        {MATRIX.map((hands, r) => (
          <tr key={hands[0]}>
            {hands.map((hand, c) => {
              const { frequencies } = summarizeHand(strategy, hand);
              const mix = frequencies ? taken(strategy.actions, frequencies) : [];
              const main = mix.reduce<(typeof mix)[number] | undefined>(
                (best, item) => (!best || item.frequency > best.frequency ? item : best),
                undefined,
              );
              const description = frequencies
                ? mix.map((m) => `${actionLabel(m.action)} ${percent(m.frequency)}`).join(", ")
                : "no data";
              const lock = locks?.(hand) ?? "none";
              const lockText =
                lock === "all" ? ", locked" : lock === "some" ? ", partly locked" : "";
              return (
                <td
                  key={hand}
                  ref={(element) => {
                    if (!element) return;
                    cells.current.set(hand, element);
                    return () => {
                      cells.current.delete(hand);
                    };
                  }}
                  role="gridcell"
                  aria-label={`${hand}: ${description}${lockText}`}
                  aria-selected={hand === selected}
                  tabIndex={r === row && c === column ? 0 : -1}
                  className={[
                    "matrix-cell",
                    frequencies ? "" : "no-data",
                    lock === "none" ? "" : `lock-${lock}`,
                    inPending(r, c) ? "matrix-pending" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onPointerDown={(event) => {
                    if (!onSelectMany || event.button !== 0) return;
                    dragging.current = true;
                    setPending({ from: [r, c], to: [r, c] });
                  }}
                  onPointerEnter={() => {
                    if (dragging.current) {
                      setPending((now) => (now ? { ...now, to: [r, c] } : now));
                      setActive([r, c]);
                    }
                  }}
                  onClick={() => {
                    if (swallowClick.current) {
                      swallowClick.current = false;
                      return;
                    }
                    setActive([r, c]);
                    onSelect(hand);
                  }}
                  onFocus={() => setActive([r, c])}
                  onKeyDown={(event) => onKeyDown(event, hand)}
                >
                  <span className="matrix-fill" aria-hidden="true">
                    {segments(mix)}
                  </span>
                  {lock !== "none" && (
                    <span className="matrix-lock" aria-hidden="true">
                      🔒
                    </span>
                  )}
                  <span className="matrix-hand">{hand}</span>
                  <span className="matrix-main">
                    {!main
                      ? "—"
                      : mix.length === 1
                        ? actionLetter(main.action)
                        : `${actionLetter(main.action)} ${Math.round(main.frequency * 100)}`}
                  </span>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
