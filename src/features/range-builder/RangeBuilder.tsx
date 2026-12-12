import { useState } from "react";
import { Button } from "../../components/Button";
import { ChoiceGroup } from "../../components/ChoiceGroup";
import { Panel } from "../../components/Panel";
import { Stack } from "../../components/Stack";
import { TextField } from "../../components/TextField";
import {
  addAction,
  categoryCombos,
  clearAll,
  createHistory,
  draftFrom,
  mixFrom,
  paint,
  redo,
  setLocked,
  toStrategy,
  undo,
  withSuits,
  type Category,
  type Draft,
  type History as EditHistory,
} from "../../core/ranges/editor";
import { combosOf, HAND_CLASSES, SUITS, type Combo, type HandClass } from "../../core/ranges/hands";
import { useShortcuts } from "../../shortcuts/react";
import { actionLabel } from "../range-viewer/actions";
import { HandDetail } from "../range-viewer/HandDetail";
import { RangeMatrix } from "../range-viewer/RangeMatrix";
import { RangeSummary } from "../range-viewer/RangeSummary";
import { rangeClient, type RangeClient } from "../../database/ranges";
import { sampleProvider } from "../../services/sample-strategies";
import type { LoadedStrategy, StrategyProvider } from "../../services/strategy-provider";
import { ExportDialog } from "../range-viewer/ExportDialog";
import { EvaluatePanel } from "./EvaluatePanel";
import { buildStrategy, type SaveRequest } from "../../services/built-strategy";
import { ClearDialog } from "./ClearDialog";
import { LoadDialog } from "./LoadDialog";
import { SaveDialog } from "./SaveDialog";

const START_ACTIONS = [
  { id: "fold", kind: "fold" },
  { id: "call", kind: "call" },
  { id: "raise2.5", kind: "raise", sizeBb: 2.5 },
] as const;

const ERASE = "erase";
type Tool = "paint" | "lock" | "unlock";
type Suit = (typeof SUITS)[number];

const CATEGORIES: { category: Category; label: string }[] = [
  { category: "pairs", label: "Pairs" },
  { category: "suited", label: "Suited" },
  { category: "offsuit", label: "Offsuit" },
  { category: "broadway", label: "Broadway" },
  { category: "aces", label: "Aces" },
  { category: "suitedConnectors", label: "Suited connectors" },
];

const SUIT_LABELS: Record<Suit, { name: string; symbol: string }> = {
  s: { name: "Spades", symbol: "♠" },
  h: { name: "Hearts", symbol: "♥" },
  d: { name: "Diamonds", symbol: "♦" },
  c: { name: "Clubs", symbol: "♣" },
};

const ALL_COMBOS: Combo[] = HAND_CLASSES.flatMap(combosOf);
const combos = (n: number) => (n === 1 ? "1 combo" : `${n} combos`);
const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

const countChanges = (a: Draft, b: Draft) =>
  ALL_COMBOS.filter(
    (combo) => a.combos[combo] !== b.combos[combo] || a.locked.has(combo) !== b.locked.has(combo),
  ).length;

interface State {
  history: EditHistory;
  /** What each undo and redo step did, newest last, for the status line. */
  undone: string[];
  redone: string[];
  message: string;
}

interface Props {
  ranges?: RangeClient;
  strategies?: StrategyProvider;
}

export function RangeBuilder({ ranges = rangeClient, strategies = sampleProvider }: Props) {
  const [state, setState] = useState<State>(() => ({
    history: createHistory(draftFrom({ actions: [...START_ACTIONS], hands: {} })),
    undone: [],
    redone: [],
    message: "",
  }));
  const [chosenBrush, setBrush] = useState("raise2.5");
  const [tool, setTool] = useState<Tool>("paint");
  const [suits, setSuits] = useState<Suit[]>([]);
  const [hand, setHand] = useState<HandClass | null>(null);
  const [clearing, setClearing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [frequency, setFrequency] = useState("100");
  const [newSize, setNewSize] = useState("");

  const { history } = state;
  const draft = history.present;
  const { actions } = draft;
  const foldAction = actions.find(({ kind }) => kind === "fold");
  const brushOptions = [
    ...actions.map((action) => ({
      value: action.id,
      label: actionLabel(action),
    })),
    { value: ERASE, label: "Erase" },
  ];
  // Undo can remove the action the brush was set to.
  const brush = brushOptions.some((o) => o.value === chosenBrush)
    ? chosenBrush
    : brushOptions[0]!.value;
  const brushLabel = brushOptions.find((option) => option.value === brush)!.label;

  /** Applies an edit; an edit that changes nothing adds no step and says so. */
  const commit = (next: EditHistory, describe: (changed: number) => string) => {
    const changed = countChanges(draft, next.present);
    if (changed === 0) {
      setState({
        ...state,
        message: "Nothing changed: those combos are locked or already so.",
      });
      return;
    }
    const message = describe(changed);
    setState({
      history: next,
      undone: [...state.undone, lowerFirst(message)],
      redone: [],
      message,
    });
  };

  /** The brush can share its combos with fold; fold itself and erasing cannot. */
  const mixes = foldAction !== undefined && brush !== ERASE && brush !== foldAction.id;

  const apply = (targets: readonly Combo[]) => {
    const aimed = withSuits(targets, suits);
    if (tool === "lock") {
      commit(setLocked(history, aimed, true), (n) => `Locked ${combos(n)}`);
    } else if (tool === "unlock") {
      commit(setLocked(history, aimed, false), (n) => `Unlocked ${combos(n)}`);
    } else if (brush === ERASE) {
      commit(paint(history, aimed, null), (n) => `Erased ${combos(n)}`);
    } else {
      const share = mixes ? Number(frequency.replace(",", ".")) : 100;
      if (!(share >= 1 && share <= 100)) {
        setState({ ...state, message: "Frequency must be between 1 and 100" });
        return;
      }
      const weights = mixes ? { [brush]: share, [foldAction!.id]: 100 - share } : { [brush]: 1 };
      commit(
        paint(history, aimed, mixFrom(actions, weights)),
        (n) => `Painted ${combos(n)} with ${brushLabel}${share < 100 ? ` at ${share}%` : ""}`,
      );
    }
  };

  const doUndo = () => {
    const label = state.undone.at(-1);
    if (label === undefined) return;
    setState({
      history: undo(history),
      undone: state.undone.slice(0, -1),
      redone: [...state.redone, label],
      message: `Undid: ${label}`,
    });
  };

  const doRedo = () => {
    const label = state.redone.at(-1);
    if (label === undefined) return;
    setState({
      history: redo(history),
      undone: [...state.undone, label],
      redone: state.redone.slice(0, -1),
      message: `Redid: ${label}`,
    });
  };

  const clear = () => {
    setClearing(false);
    commit(clearAll(history), (n) => `Cleared ${combos(n)}`);
  };

  const addSize = () => {
    const size = Number(newSize.trim().replace(",", "."));
    if (!(Number.isFinite(size) && size > 0)) {
      setState({
        ...state,
        message: "Raise size must be a positive number of big blinds",
      });
      return;
    }
    const action = { id: `raise${size}`, kind: "raise" as const, sizeBb: size };
    const label = actionLabel(action);
    if (actions.some(({ id }) => id === action.id)) {
      setState({ ...state, message: `${label} already exists` });
      return;
    }
    setState({
      history: addAction(history, action),
      undone: [...state.undone, `added ${label}`],
      redone: [],
      message: `Added ${label}`,
    });
    setNewSize("");
  };

  const load = ({ name, strategy }: LoadedStrategy) => {
    const first = strategy.actions.find(({ kind }) => kind !== "fold") ?? strategy.actions[0]!;
    setBrush(first.id);
    setHand(null);
    setLoading(false);
    setState({
      history: createHistory(draftFrom(strategy)),
      undone: [],
      redone: [],
      message: `Loaded ${name}`,
    });
  };

  const save = async (request: SaveRequest) => {
    const result = buildStrategy(crypto.randomUUID(), request, toStrategy(draft));
    if (!result.ok) return result.errors;
    try {
      await ranges.save(result.loaded);
    } catch (reason) {
      return [`Could not save: ${String(reason)}`];
    }
    setSaving(false);
    setState((now) => ({ ...now, message: `Saved ${result.loaded.name}` }));
    return [];
  };

  const erase = (target: HandClass) =>
    commit(paint(history, withSuits(combosOf(target), suits), null), (n) => `Erased ${combos(n)}`);

  const empty = Object.keys(draft.combos).length === 0;

  useShortcuts({
    undo: doUndo,
    redo: doRedo,
    clearRange: () => setClearing(true),
    save: () => {
      if (empty) setState({ ...state, message: "Nothing to save: paint some combos first." });
      else setSaving(true);
    },
  });

  const locked = draft.locked.size;
  const lockState = (target: HandClass) => {
    const count = combosOf(target).filter((combo) => draft.locked.has(combo)).length;
    return count === 0 ? "none" : count === combosOf(target).length ? "all" : "some";
  };

  return (
    <Stack>
      <div className="toolbar">
        <ChoiceGroup legend="Brush" options={brushOptions} value={brush} onChange={setBrush} />
        <ChoiceGroup
          legend="Tool"
          options={[
            { value: "paint" as Tool, label: "Paint" },
            { value: "lock" as Tool, label: "Lock" },
            { value: "unlock" as Tool, label: "Unlock" },
          ]}
          value={tool}
          onChange={setTool}
        />
        <fieldset className="choices">
          <legend>Suits (none chosen means all)</legend>
          {SUITS.map((suit) => (
            <label key={suit} className="choice">
              <input
                type="checkbox"
                checked={suits.includes(suit)}
                onChange={(event) =>
                  setSuits((all) =>
                    event.target.checked ? [...all, suit] : all.filter((s) => s !== suit),
                  )
                }
              />
              <span>
                <span aria-hidden="true">{SUIT_LABELS[suit].symbol} </span>
                {SUIT_LABELS[suit].name}
              </span>
            </label>
          ))}
        </fieldset>
      </div>
      <div className="toolbar">
        <TextField
          label="Frequency (%)"
          type="number"
          min={1}
          max={100}
          value={frequency}
          disabled={!mixes}
          hint="The rest goes to fold."
          onChange={(event) => setFrequency(event.target.value)}
        />
        <TextField
          label="New raise size (bb)"
          inputMode="decimal"
          value={newSize}
          onChange={(event) => setNewSize(event.target.value)}
        />
        <Button onClick={addSize}>Add raise size</Button>
      </div>
      <div className="toolbar">
        <fieldset className="choices">
          <legend>Apply to a category</legend>
          {CATEGORIES.map(({ category, label }) => (
            <Button key={category} onClick={() => apply(categoryCombos(category))}>
              {label}
            </Button>
          ))}
        </fieldset>
        <Button onClick={doUndo} disabled={state.undone.length === 0}>
          Undo
        </Button>
        <Button onClick={doRedo} disabled={state.redone.length === 0}>
          Redo
        </Button>
        <Button onClick={() => setClearing(true)}>Clear range</Button>
        <Button onClick={() => setLoading(true)}>Load range</Button>
        <Button onClick={() => setExporting(true)} disabled={empty}>
          Export range
        </Button>
        <Button
          aria-pressed={evaluating}
          onClick={() => setEvaluating((on) => !on)}
          disabled={empty}
        >
          Evaluate
        </Button>
        <Button onClick={() => setSaving(true)} disabled={empty}>
          Save range
        </Button>
      </div>
      <p role="status">{state.message}</p>
      <div className="viewer">
        <RangeMatrix
          strategy={toStrategy(draft)}
          selected={hand}
          onSelect={(target) => {
            setHand(target);
            if (target) apply(combosOf(target));
          }}
          onSelectMany={(targets) => {
            setHand(targets.at(-1) ?? null);
            apply(targets.flatMap(combosOf));
          }}
          onDelete={erase}
          locks={lockState}
        />
        <Stack>
          <RangeSummary strategy={toStrategy(draft)} />
          <HandDetail strategy={toStrategy(draft)} hand={hand} />
          <Panel title="Locks">
            <p>{`Locked combos: ${locked}`}</p>
            <Button
              disabled={locked === 0}
              onClick={() =>
                commit(setLocked(history, [...draft.locked], false), (n) => `Unlocked ${combos(n)}`)
              }
            >
              Unlock all
            </Button>
          </Panel>
        </Stack>
      </div>
      {evaluating && !empty && (
        <EvaluatePanel
          strategy={toStrategy(draft)}
          provider={strategies}
          ranges={ranges}
          onSelect={setHand}
        />
      )}
      <ExportDialog
        open={exporting}
        strategy={exporting ? toStrategy(draft) : null}
        onClose={() => setExporting(false)}
      />
      <SaveDialog open={saving} onSave={save} onClose={() => setSaving(false)} />
      <LoadDialog open={loading} ranges={ranges} onLoad={load} onClose={() => setLoading(false)} />
      <ClearDialog open={clearing} onClear={clear} onClose={() => setClearing(false)} />
    </Stack>
  );
}
