import { useRef, useState, type KeyboardEvent } from "react";
import { MATRIX, type HandClass } from "../../core/ranges/hands";
import { summarizeHand, type Strategy } from "../../core/ranges/strategy";
import { actionLabel, actionLetter, percent, segments, taken } from "./actions";

interface Props {
  strategy: Strategy;
  selected: HandClass | null;
  onSelect: (hand: HandClass | null) => void;
  /** Builder only: how many of a hand's combos are locked. */
  locks?: (hand: HandClass) => "none" | "some" | "all";
  /** Builder only: Delete acts on the focused hand instead of clearing the selection. */
  onDelete?: (hand: HandClass) => void;
}

const LAST = MATRIX.length - 1;
const clamp = (index: number) => Math.min(LAST, Math.max(0, index));

/** ARIA grid: one tab stop, arrows move, Space or Enter select, Delete clears. */
export function RangeMatrix({ strategy, selected, onSelect, locks, onDelete }: Props) {
  const [[row, column], setActive] = useState<[number, number]>([0, 0]);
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
      setActive([nextRow, nextColumn]);
      cells.current.get(MATRIX[nextRow]![nextColumn]!)?.focus();
    } else if (!ends && (event.key === " " || event.key === "Enter")) {
      event.preventDefault();
      onSelect(hand);
    } else if (!ends && event.key === "Delete") {
      event.preventDefault();
      if (onDelete) onDelete(hand);
      else onSelect(null);
    }
  };

  return (
    <table role="grid" aria-label="Range matrix" className="matrix">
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
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() => {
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
