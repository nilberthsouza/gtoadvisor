import { useState } from "react";
import { Button } from "../../components/Button";
import { ChoiceGroup } from "../../components/ChoiceGroup";
import { Panel } from "../../components/Panel";
import { Select } from "../../components/Select";
import { Stack } from "../../components/Stack";
import { TextField } from "../../components/TextField";
import {
  actionId,
  addAction,
  CATEGORY_NAMES,
  categoryCombos,
  clearAll,
  createHistory,
  draftFrom,
  lockedUses,
  mixFrom,
  paint,
  redo,
  removeAction,
  resizeAction,
  sameAction,
  setLocked,
  toStrategy,
  undo,
  withSuits,
  type Category,
  type Draft,
  type History as EditHistory,
} from "../../core/ranges/editor";
import type { ActionKind } from "../../core/ranges/strategy";
import { combosOf, HAND_CLASSES, SUITS, type Combo, type HandClass } from "../../core/ranges/hands";
import { useShortcuts } from "../../shortcuts/react";
import { actionLabel } from "../range-viewer/actions";
import { HandDetail } from "../range-viewer/HandDetail";
import { RangeMatrix } from "../range-viewer/RangeMatrix";
import { RangeSummary } from "../range-viewer/RangeSummary";
import { rangeClient, type RangeClient } from "../../database/ranges";
import type { SolverRunClient } from "../../database/solver-runs";
import { sampleProvider } from "../../services/sample-strategies";
import type { LoadedStrategy, StrategyProvider } from "../../services/strategy-provider";
import { ExportDialog } from "../range-viewer/ExportDialog";
import { EvaluatePanel } from "./EvaluatePanel";
import { buildStrategy, type SaveRequest } from "../../services/built-strategy";
import { ClearDialog } from "./ClearDialog";
import { LoadDialog } from "./LoadDialog";
import { OpponentView } from "./OpponentView";
import { Statistics } from "./Statistics";
import { SaveDialog } from "./SaveDialog";

const START_ACTIONS = [
  { id: "fold", kind: "fold" },
  { id: "call", kind: "call" },
  { id: "raise2.5", kind: "raise", sizeBb: 2.5 },
] as const;

const ERASE = "erase";
type Tool = "paint" | "lock" | "unlock";
type Suit = (typeof SUITS)[number];

const CATEGORIES = Object.keys(CATEGORY_NAMES) as Category[];

const NEW_ACTIONS: { value: ActionKind; label: string }[] = [
  { value: "raise", label: "Raise" },
  { value: "bet", label: "Bet" },
  { value: "call", label: "Call" },
  { value: "check", label: "Check" },
  { value: "allin", label: "All-in" },
  { value: "fold", label: "Fold" },
];
const isSized = (kind: ActionKind) => kind === "bet" || kind === "raise";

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
  solverRuns?: SolverRunClient;
}

export function RangeBuilder({ ranges = rangeClient, strategies = sampleProvider, solverRuns }: Props) {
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
  const [newKind, setNewKind] = useState<ActionKind>("raise");
  const [chosenRest, setRest] = useState("fold");
  const [opponent, setOpponent] = useState(false);
  /** The stored range this draft came from or was last saved as. */
  const [source, setSource] = useState<LoadedStrategy | null>(null);

  const { history } = state;
  const draft = history.present;
  const { actions } = draft;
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

  /** The brush can share its combos with one other action; erasing cannot. */
  const others = actions.filter(({ id }) => id !== brush);
  const mixes = brush !== ERASE && others.length > 0;
  const rest =
    others.find(({ id }) => id === chosenRest) ??
    others.find(({ kind }) => kind === "fold") ??
    others[0];
  const brushAction = actions.find(({ id }) => id === brush);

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
      const weights = mixes ? { [brush]: share, [rest!.id]: 100 - share } : { [brush]: 1 };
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

  const say = (message: string) => setState({ ...state, message });

  /** Records an action edit as one undo step. */
  const step = (next: EditHistory, done: string) =>
    setState({
      history: next,
      undone: [...state.undone, lowerFirst(done)],
      redone: [],
      message: done,
    });

  /** The typed size, or null after saying why not. */
  const readSize = () => {
    const size = Number(newSize.trim().replace(",", "."));
    if (Number.isFinite(size) && size > 0) return size;
    say("Size must be a positive number of big blinds");
    return null;
  };

  const add = () => {
    let sizeBb: number | undefined;
    if (isSized(newKind)) {
      const size = readSize();
      if (size === null) return;
      sizeBb = size;
    }
    const wanted = sizeBb === undefined ? { kind: newKind } : { kind: newKind, sizeBb };
    const label = actionLabel({ id: "", ...wanted });
    if (actions.some((action) => sameAction(action, wanted))) {
      say(`${label} already exists`);
      return;
    }
    step(addAction(history, { id: actionId(actions, wanted), ...wanted }), `Added ${label}`);
    setNewSize("");
  };

  const lockedMessage = (label: string) => `Locked combos use ${label}: unlock them first`;

  const resize = () => {
    const size = readSize();
    if (size === null || !brushAction) return;
    const label = actionLabel(brushAction);
    const next = resizeAction(history, brush, size);
    if (next === history) {
      say(lockedUses(draft, brush) ? lockedMessage(label) : "That size already exists");
      return;
    }
    const resized = next.present.actions[actions.indexOf(brushAction)]!;
    step(next, `Resized ${label} to ${actionLabel(resized)}`);
    setBrush(resized.id);
    setNewSize("");
  };

  const remove = () => {
    if (!brushAction) return;
    const label = actionLabel(brushAction);
    const next = removeAction(history, brush);
    if (next === history) {
      say(lockedUses(draft, brush) ? lockedMessage(label) : "A range needs at least one action");
      return;
    }
    step(next, `Removed ${label}`);
  };

  const load = (range: LoadedStrategy) => {
    const { name, strategy, locks } = range;
    const first = strategy.actions.find(({ kind }) => kind !== "fold") ?? strategy.actions[0]!;
    setBrush(first.id);
    setHand(null);
    setLoading(false);
    setSource(range);
    setState({
      history: createHistory(draftFrom(strategy, locks)),
      undone: [],
      redone: [],
      message: `Loaded ${name}`,
    });
  };

  /** Only a range the user built can be saved over. */
  const overwritable = source?.provenance.origin === "user_created" ? source : null;

  const save = async (request: SaveRequest, overwrite: boolean) => {
    const target = overwrite ? overwritable : null;
    const id = target?.id ?? crypto.randomUUID();
    const result = buildStrategy(id, request, toStrategy(draft));
    if (!result.ok) return result.errors;
    const loaded = { ...result.loaded, locks: [...draft.locked] };
    try {
      await (target ? ranges.update(loaded) : ranges.save(loaded));
    } catch (reason) {
      return [`Could not save: ${String(reason)}`];
    }
    setSource(loaded);
    setSaving(false);
    setState((now) => ({ ...now, message: `Saved ${loaded.name}` }));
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
          onChange={(event) => setFrequency(event.target.value)}
        />
        <Select
          label="Rest goes to"
          options={others.map((action) => ({ value: action.id, label: actionLabel(action) }))}
          value={rest?.id ?? ""}
          disabled={!mixes}
          onChange={(event) => setRest(event.target.value)}
        />
      </div>
      <div className="toolbar">
        <Select
          label="New action"
          options={NEW_ACTIONS}
          value={newKind}
          onChange={(event) => setNewKind(event.target.value as ActionKind)}
        />
        <TextField
          label="Size (bb)"
          hint="For bet and raise."
          inputMode="decimal"
          value={newSize}
          onChange={(event) => setNewSize(event.target.value)}
        />
        <Button onClick={add}>Add action</Button>
        {brushAction && isSized(brushAction.kind) && (
          <Button onClick={resize}>{`Resize ${actionLabel(brushAction)}`}</Button>
        )}
        {brushAction && actions.length > 1 && (
          <Button onClick={remove}>{`Remove ${actionLabel(brushAction)}`}</Button>
        )}
      </div>
      <div className="toolbar">
        <fieldset className="choices">
          <legend>Apply to a category</legend>
          {CATEGORIES.map((category) => (
            <Button key={category} onClick={() => apply(categoryCombos(category))}>
              {CATEGORY_NAMES[category]}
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
        <Button aria-pressed={opponent} onClick={() => setOpponent((on) => !on)}>
          Opponent view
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
          <Statistics draft={draft} />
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
          runs={solverRuns}
          ranges={ranges}
          spot={source ?? { position: null, stackBb: null }}
          onSelect={setHand}
        />
      )}
      {opponent && <OpponentView provider={strategies} ranges={ranges} />}
      <ExportDialog
        open={exporting}
        strategy={exporting ? toStrategy(draft) : null}
        onClose={() => setExporting(false)}
      />
      <SaveDialog
        open={saving}
        onSave={save}
        saved={
          overwritable && {
            name: overwritable.name,
            position: overwritable.position ?? "",
            stack: overwritable.stackBb === null ? "" : String(overwritable.stackBb),
          }
        }
        onClose={() => setSaving(false)}
      />
      <LoadDialog
        open={loading}
        ranges={ranges}
        onLoad={load}
        onDelete={(id) => setSource((current) => (current?.id === id ? null : current))}
        onClose={() => setLoading(false)}
      />
      <ClearDialog open={clearing} onClear={clear} onClose={() => setClearing(false)} />
    </Stack>
  );
}
