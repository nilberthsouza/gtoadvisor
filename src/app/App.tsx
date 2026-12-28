import { useCallback, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "../components/Button";
import { Stack } from "../components/Stack";
import { Tabs } from "../components/Tabs";
import { Tooltip } from "../components/Tooltip";
import type { DatabaseStatus } from "../database/client";
import { DEFAULT_CONFIGURATION, newDrillId, type DrillDraft } from "../core/drills/drill";
import { backupClient, type BackupClient } from "../database/backup";
import { drillClient, type DrillClient } from "../database/drills";
import { DrillsView } from "../features/drills/DrillsView";
import { BackupPanel } from "../features/settings/BackupPanel";
import { rangeClient, type RangeClient } from "../database/ranges";
import { engineClient } from "../engine-client";
import type { EngineClient } from "../engine-client/client";
import { AnalyzeView } from "../features/analyze/AnalyzeView";
import { StarterPack } from "../features/analyze/StarterPack";
import { valueNetClient, type ValueNetClient } from "../engine-client/value-net";
import { locateEngine as desktopLocate, type LocateEngine } from "../engine-client/locate";
import { solverRunClient, type SolverRunClient } from "../database/solver-runs";
import { trainingClient, type TrainingClient } from "../database/training";
import { solutionClient, type SolutionClient } from "../database/solutions";
import { RangeBuilder } from "../features/range-builder/RangeBuilder";
import { PracticeView } from "../features/training/PracticeView";
import { PreflopStudy } from "../features/range-viewer/PreflopStudy";
import { RangeViewer } from "../features/range-viewer/RangeViewer";
import { SettingsView } from "../features/settings/SettingsView";
import { SolutionLibrary } from "../features/solution-library/SolutionLibrary";
import { sampleProvider } from "../services/sample-strategies";
import type { StrategyProvider } from "../services/strategy-provider";
import { useSingleKeyPreference } from "../shortcuts/preference";
import { ShortcutProvider, useShortcuts } from "../shortcuts/react";
import { SECTIONS, type Section } from "./sections";
import { StoragePanel } from "./StoragePanel";
import { useStorageStatus } from "./useStorageStatus";

interface Props {
  loadStatus: () => Promise<DatabaseStatus>;
  solutions?: SolutionClient;
  strategies?: StrategyProvider;
  ranges?: RangeClient;
  training?: TrainingClient;
  engine?: EngineClient;
  locateEngine?: LocateEngine;
  valueNet?: ValueNetClient;
  solverRuns?: SolverRunClient;
  drills?: DrillClient;
  backups?: BackupClient;
  /** Fixes the dealing of the trainer, for tests. */
  trainerSeed?: number;
}

export function App({
  loadStatus,
  solutions = solutionClient,
  strategies = sampleProvider,
  ranges = rangeClient,
  training = trainingClient,
  engine = engineClient,
  locateEngine = desktopLocate,
  valueNet = valueNetClient,
  solverRuns = solverRunClient,
  drills = drillClient,
  backups = backupClient,
  trainerSeed,
}: Props) {
  const [singleKeys, setSingleKeys] = useSingleKeyPreference();
  return (
    <ShortcutProvider singleKeys={singleKeys}>
      <Shell
        loadStatus={loadStatus}
        solutions={solutions}
        strategies={strategies}
        ranges={ranges}
        training={training}
        engine={engine}
        locateEngine={locateEngine}
        valueNet={valueNet}
        solverRuns={solverRuns}
        drills={drills}
        backups={backups}
        trainerSeed={trainerSeed}
        singleKeys={singleKeys}
        onSingleKeysChange={setSingleKeys}
      />
    </ShortcutProvider>
  );
}

interface ShellProps extends Props {
  solutions: SolutionClient;
  strategies: StrategyProvider;
  ranges: RangeClient;
  training: TrainingClient;
  engine: EngineClient;
  locateEngine: LocateEngine;
  valueNet: ValueNetClient;
  solverRuns: SolverRunClient;
  drills: DrillClient;
  backups: BackupClient;
  singleKeys: boolean;
  onSingleKeysChange: (enabled: boolean) => void;
}

function Shell({
  loadStatus,
  solutions,
  strategies,
  ranges,
  training,
  engine,
  locateEngine,
  valueNet,
  solverRuns,
  drills,
  backups,
  trainerSeed,
  singleKeys,
  onSingleKeysChange,
}: ShellProps) {
  const storage = useStorageStatus(loadStatus);
  const [section, setSection] = useState<Section>("Study");
  const [focusMode, setFocusMode] = useState(false);
  // Counts the saves of the starter pack, so the history in Analyze reloads.
  const [packSaves, setPackSaves] = useState(0);
  const packSaved = useCallback(() => setPackSaves((n) => n + 1), []);
  const heading = useRef<HTMLHeadingElement>(null);
  const sidebar = useRef<HTMLElement>(null);

  // The drill chosen in Drills, until another section is opened from the menu.
  const [drill, setDrill] = useState<DrillDraft>();

  const open = (next: Section, play?: DrillDraft) => {
    setDrill(play);
    flushSync(() => setSection(next));
    heading.current?.focus();
  };

  const toggleFocusMode = () => {
    const focusWasInSidebar = sidebar.current?.contains(document.activeElement);
    flushSync(() => setFocusMode((on) => !on));
    if (focusWasInSidebar) heading.current?.focus();
  };

  useShortcuts({ focusMode: toggleFocusMode });

  return (
    <div className={focusMode ? "shell shell-focus" : "shell"}>
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <header ref={sidebar} className="sidebar" hidden={focusMode}>
        <h1>GTOAdvisor</h1>
        <nav aria-label="Main">
          <ul>
            {SECTIONS.map((name) => (
              <li key={name}>
                <Button
                  variant="nav"
                  aria-current={name === section ? "page" : undefined}
                  onClick={() => open(name)}
                >
                  {name}
                </Button>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main id="content" className="content" tabIndex={-1}>
        <div className="content-header">
          <h2 ref={heading} tabIndex={-1}>
            {section}
          </h2>
          <Tooltip
            text={
              singleKeys ? "Hide the navigation (F)" : "Hide the navigation"
            }
          >
            <Button
              aria-pressed={focusMode}
              aria-keyshortcuts={singleKeys ? "F" : undefined}
              onClick={toggleFocusMode}
            >
              Focus mode
            </Button>
          </Tooltip>
        </div>
        <Stack>
          {storage.kind === "error" && (
            <p role="alert" className="alert">
              {storage.message}
            </p>
          )}
          <StarterPack
            inAnalyze={section === "Analyze"}
            locate={locateEngine}
            engine={engine}
            runs={solverRuns}
            provider={strategies}
            ranges={ranges}
            onSaved={packSaved}
          />
          {section === "Study" ? (
            <Tabs
              label="Study views"
              tabs={[
                { id: "line", label: "Preflop line", content: <PreflopStudy engine={engine} runs={solverRuns} /> },
                {
                  id: "ranges",
                  label: "My ranges",
                  content: <RangeViewer provider={strategies} ranges={ranges} />,
                },
              ]}
            />
          ) : section === "Practice" ? (
            <PracticeView
              seed={trainerSeed}
              training={training}
              drill={drill}
              onSaveDrill={(name, setup) =>
                drills.save([
                  {
                    id: newDrillId(),
                    name,
                    description: "",
                    configuration: { ...DEFAULT_CONFIGURATION, ...setup },
                    tags: [],
                  },
                ])
              }
            />
          ) : section === "Drills" ? (
            <DrillsView client={drills} onPlay={(chosen) => open("Practice", chosen)} />
          ) : section === "Analyze" ? (
            <AnalyzeView
              engine={engine}
              provider={strategies}
              ranges={ranges}
              runs={solverRuns}
              savedElsewhere={packSaves}
              valueNet={valueNet}
            />
          ) : section === "Range Builder" ? (
            <RangeBuilder ranges={ranges} strategies={strategies} solverRuns={solverRuns} />
          ) : section === "Solutions" ? (
            <SolutionLibrary client={solutions} />
          ) : (
            <SettingsView
              storage={
                <Stack>
                  <StoragePanel state={storage} />
                  {storage.kind === "ready" && (
                    <BackupPanel
                      client={backups}
                      databasePath={storage.status.path}
                      onRestored={() => window.location.reload()}
                    />
                  )}
                </Stack>
              }
              singleKeys={singleKeys}
              onSingleKeysChange={onSingleKeysChange}
            />
          )}
        </Stack>
      </main>
    </div>
  );
}
