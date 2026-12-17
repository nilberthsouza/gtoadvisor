// What the engine says, validated against contract 1.x (copy of the schema in ./contract). The app
// talks to the engine only through these messages and never trusts a line it has not parsed here.

export const SUPPORTED_MAJOR = 1;

export class EngineProtocolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EngineProtocolError";
  }
}

export const ERROR_CODES = [
  "INVALID_REQUEST",
  "UNSUPPORTED_SCHEMA_VERSION",
  "UNSUPPORTED_CONFIGURATION",
  "JOB_NOT_FOUND",
  "CHECKPOINT_CORRUPT",
  "INSUFFICIENT_MEMORY",
  "INTERNAL",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const JOB_STATUSES = [
  "created",
  "validating",
  "queued",
  "running",
  "paused",
  "checkpointed",
  "completed",
  "partial",
  "cancelled",
  "failed",
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export type ConvergenceStatus = "converged" | "not_converged" | "unknown";

export interface Convergence {
  status: ConvergenceStatus;
  exploitability_percent_pot?: number;
  exploitability_bb?: number;
}

export interface ResultMetadata {
  algorithm: string;
  algorithm_version: string;
  iterations: number;
  seed: number;
  computation_time_ms: number;
  convergence: Convergence;
  [key: string]: unknown;
}

export interface NodeStrategy {
  node?: number;
  player: string;
  path: string[];
  board?: string[];
  actions: string[];
  /** Hand or combo to one probability per action, in the order of `actions`. */
  frequencies: Record<string, number[]>;
  ev_bb?: Record<string, number[]>;
}

export interface BatchItem {
  index: number;
  total: number;
  board?: string[];
  parameter?: string;
  value?: unknown;
}

interface Base {
  schema_version: string;
  job_id?: string;
  item?: BatchItem;
}

export type EngineMessage =
  | (Base & { type: "capabilities" })
  | (Base & { type: "accepted" })
  | (Base & { type: "progress"; progress: Progress })
  | (Base & { type: "status"; status: JobStatus; progress?: Progress })
  | (Base & {
      type: "result";
      job_id: string;
      status: "completed" | "partial";
      solution_id: string;
      metadata: ResultMetadata;
      strategies: NodeStrategy[];
      warnings: string[];
    })
  | (Base & { type: "error"; error: { code: ErrorCode; message: string } })
  | (Base & { type: "estimate"; estimate: Record<string, unknown> });

export interface Progress {
  iterations_done: number;
  iterations_total: number;
  exploitability_percent_pot?: number;
  exploitability_bb?: number;
}

const TYPES = [
  "capabilities",
  "accepted",
  "progress",
  "status",
  "result",
  "error",
  "estimate",
];
const SUM_TOLERANCE = 1e-6;

const fail = (what: string): never => {
  throw new EngineProtocolError(what);
};
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isCount = (v: unknown, min = 0): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= min;
const isStrings = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === "string");

function checkProgress(value: unknown, where: string): Progress {
  if (
    !isObject(value) ||
    !isCount(value.iterations_done) ||
    !isCount(value.iterations_total, 1)
  ) {
    fail(`${where}: invalid progress`);
  }
  return value as unknown as Progress;
}

function checkTable(
  value: unknown,
  actions: number,
  where: string,
  sum: boolean,
) {
  if (!isObject(value)) fail(`${where} is not an object`);
  for (const [hand, row] of Object.entries(value as Record<string, unknown>)) {
    if (
      !Array.isArray(row) ||
      row.length !== actions ||
      !row.every((x) => typeof x === "number")
    ) {
      fail(`${where} of ${hand} does not match the ${actions} actions`);
    }
    if (sum) {
      const total = (row as number[]).reduce((a, b) => a + b, 0);
      if (
        (row as number[]).some((x) => x < 0) ||
        Math.abs(total - 1) > SUM_TOLERANCE
      ) {
        fail(
          `${where} of ${hand}: probabilities must sum to 1 (they sum to ${total})`,
        );
      }
    }
  }
}

function checkStrategy(value: unknown): NodeStrategy {
  if (!isObject(value)) return fail("a strategy is not an object");
  const { player, path, actions, frequencies, ev_bb } = value;
  if (typeof player !== "string" || !isStrings(path) || !isStrings(actions)) {
    fail("a strategy lacks player, path or actions");
  }
  const count = (actions as string[]).length;
  checkTable(frequencies, count, "frequencies", true);
  if (ev_bb !== undefined) checkTable(ev_bb, count, "ev_bb", false);
  return value as unknown as NodeStrategy;
}

function checkMetadata(value: unknown): ResultMetadata {
  if (!isObject(value)) return fail("result metadata is missing");
  const {
    algorithm,
    algorithm_version,
    iterations,
    seed,
    computation_time_ms,
    convergence,
  } = value;
  if (
    typeof algorithm !== "string" ||
    typeof algorithm_version !== "string" ||
    !isCount(iterations) ||
    !isCount(seed) ||
    !isCount(computation_time_ms)
  ) {
    fail("result metadata lacks algorithm, version, iterations, seed or time");
  }
  if (
    !isObject(convergence) ||
    !["converged", "not_converged", "unknown"].includes(
      convergence.status as string,
    )
  ) {
    fail("convergence.status must be converged, not_converged or unknown");
  }
  return value as unknown as ResultMetadata;
}

/** Parses one message, or throws `EngineProtocolError` saying what is wrong with it. */
export function parseMessage(line: string): EngineMessage {
  let raw: unknown;
  try {
    raw = JSON.parse(line);
  } catch {
    return fail("the engine sent a line that is not JSON");
  }
  if (!isObject(raw))
    return fail("the engine sent something that is not a message");

  const version = raw.schema_version;
  const match =
    typeof version === "string" ? /^(\d+)\.(\d+)$/.exec(version) : null;
  if (!match) return fail("the message has no valid schema_version");
  if (Number(match[1]) !== SUPPORTED_MAJOR) {
    return fail(
      `UNSUPPORTED_SCHEMA_VERSION: the engine speaks contract ${version}; this app supports major ${SUPPORTED_MAJOR}`,
    );
  }
  const type = raw.type;
  if (typeof type !== "string" || !TYPES.includes(type))
    return fail("unknown message type");
  if (raw.job_id !== undefined && typeof raw.job_id !== "string")
    fail("job_id must be text");
  if (raw.item !== undefined) {
    const item = raw.item;
    if (!isObject(item) || !isCount(item.index) || !isCount(item.total, 1))
      fail("invalid item");
  }

  switch (type) {
    case "progress":
      checkProgress(raw.progress, "progress");
      break;
    case "status":
      if (!JOB_STATUSES.includes(raw.status as JobStatus))
        fail("unknown job status");
      break;
    case "result":
      if (
        typeof raw.job_id !== "string" ||
        typeof raw.solution_id !== "string"
      ) {
        fail("a result needs job_id and solution_id");
      }
      if (raw.status !== "completed" && raw.status !== "partial") {
        fail("a result is completed or partial");
      }
      checkMetadata(raw.metadata);
      if (!Array.isArray(raw.strategies)) fail("a result needs strategies");
      (raw.strategies as unknown[]).forEach(checkStrategy);
      if (!isStrings(raw.warnings)) fail("a result needs warnings");
      break;
    case "error": {
      const error = raw.error;
      if (
        !isObject(error) ||
        !ERROR_CODES.includes(error.code as ErrorCode) ||
        typeof error.message !== "string"
      ) {
        fail("invalid error message");
      }
      break;
    }
    case "estimate":
      if (!isObject(raw.estimate)) fail("an estimate needs its figures");
      break;
  }
  return raw as unknown as EngineMessage;
}

/** Newline-delimited output of the engine; blank lines are ignored. */
export function parseMessages(text: string): EngineMessage[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map(parseMessage);
}
