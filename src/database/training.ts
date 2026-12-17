import { invoke as tauriInvoke } from "@tauri-apps/api/core";

type Invoke = (
  command: string,
  args?: Record<string, unknown>,
) => Promise<unknown>;

/** What the interface needs to rebuild a session; fixed when the session starts (BR-8). */
export interface SessionConfiguration {
  seed: number;
  rng: "off" | "high" | "low";
  spot: string;
  /** The drill being played, as it was when the session started. */
  drill?: { id: string; name: string };
}

/** Mirrors `TrainingDecision` in Rust. */
export interface StoredDecision {
  id: string;
  sessionId: string;
  handNumber: number;
  /** 0 for the first path of a hand; "try another action" starts the next one. */
  branch: number;
  sequence: number;
  hand: string;
  position: string;
  street: string;
  board: string;
  nodePath: string;
  selectedAction: string;
  referenceStrategy: unknown;
  correctness: string;
  score: number | null;
  metadata: Record<string, unknown>;
}

export interface OpenSession {
  id: string;
  startedAt: string;
  configuration: SessionConfiguration;
  totalHands: number;
  decisions: StoredDecision[];
}

export interface TrainingClient {
  start: (id: string, configuration: SessionConfiguration) => Promise<void>;
  record: (decision: StoredDecision) => Promise<void>;
  finish: (id: string) => Promise<void>;
  /** The newest session that was not finished, or null. */
  open: () => Promise<OpenSession | null>;
}

function isConfiguration(value: unknown): value is SessionConfiguration {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.seed === "number" &&
    (v.rng === "off" || v.rng === "high" || v.rng === "low") &&
    typeof v.spot === "string"
  );
}

function isDecision(value: unknown): value is StoredDecision {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.sessionId === "string" &&
    Number.isInteger(v.handNumber) &&
    Number.isInteger(v.branch) &&
    Number.isInteger(v.sequence) &&
    typeof v.nodePath === "string" &&
    typeof v.selectedAction === "string" &&
    (v.score === null || typeof v.score === "number")
  );
}

function isOpenSession(value: unknown): value is OpenSession {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.startedAt === "string" &&
    isConfiguration(v.configuration) &&
    typeof v.totalHands === "number" &&
    Array.isArray(v.decisions) &&
    v.decisions.every(isDecision)
  );
}

export function createTrainingClient(
  invoke: Invoke = tauriInvoke,
): TrainingClient {
  return {
    async start(id, configuration) {
      const drillId = configuration.drill?.id;
      await invoke("start_training_session", {
        session: { id, configuration, ...(drillId && { drillId }) },
      });
    },
    async record(decision) {
      await invoke("record_training_decision", { decision });
    },
    async finish(id) {
      await invoke("finish_training_session", { id });
    },
    async open() {
      const result = await invoke("open_training_session");
      if (result === null) return null;
      if (!isOpenSession(result))
        throw new Error("Invalid training session from backend");
      return result;
    },
  };
}

/** A client that stores nothing, for tests and for running outside the desktop app. */
export const noTraining: TrainingClient = {
  start: async () => {},
  record: async () => {},
  finish: async () => {},
  open: async () => null,
};

/** The real client inside the desktop app; outside it (browser, tests) nothing is stored. */
export const trainingClient: TrainingClient =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window
    ? createTrainingClient()
    : noTraining;
