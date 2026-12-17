// Runs one request against the engine through a transport and turns the messages into an outcome.
// The transport only moves lines (a child process, a service or a mock); every line is parsed and
// validated here. A result is "converged" only if the engine's own `convergence.status` says so.

import {
  parseMessage,
  type BatchItem,
  type EngineMessage,
  type ErrorCode,
  type Progress,
} from "./messages";

export interface EngineTransport {
  /** Sends the request and yields the engine's output, one message per line. */
  run: (request: unknown, signal?: AbortSignal) => AsyncIterable<string>;
}

export type ResultMessage = Extract<EngineMessage, { type: "result" }>;

export class EngineRunError extends Error {
  constructor(
    message: string,
    readonly code: ErrorCode | "NO_RESULT" | "CANCELLED",
    readonly item?: BatchItem,
  ) {
    super(message);
    this.name = "EngineRunError";
  }
}

export interface SolveOutcome {
  jobId: string | null;
  /** One per solved item; a plain solve has one. */
  results: ResultMessage[];
  /** Items that failed while the rest went on. */
  errors: { code: ErrorCode; message: string; item?: BatchItem }[];
}

export interface RunOptions {
  onProgress?: (progress: Progress, item?: BatchItem) => void;
  signal?: AbortSignal;
}

export interface EngineClient {
  solve: (request: unknown, options?: RunOptions) => Promise<SolveOutcome>;
  /** A dry run: the size of the tree and its memory, without solving. */
  estimate: (
    request: unknown,
    options?: RunOptions,
  ) => Promise<Record<string, unknown>>;
}

/** True only for a finished run whose engine reported convergence. */
export function isConverged(result: ResultMessage): boolean {
  return (
    result.status === "completed" &&
    result.metadata.convergence.status === "converged"
  );
}

async function* messages(
  transport: EngineTransport,
  request: unknown,
  signal?: AbortSignal,
) {
  const cancelled = () =>
    new EngineRunError("The run was cancelled", "CANCELLED");
  if (signal?.aborted) throw cancelled();
  for await (const line of transport.run(request, signal)) {
    if (signal?.aborted) throw cancelled();
    if (line.trim() === "") continue;
    yield parseMessage(line);
  }
  if (signal?.aborted) throw cancelled();
}

export function createEngineClient(transport: EngineTransport): EngineClient {
  return {
    async solve(request, { onProgress, signal } = {}) {
      const outcome: SolveOutcome = { jobId: null, results: [], errors: [] };
      let fatal: EngineRunError | null = null;
      for await (const message of messages(transport, request, signal)) {
        if (message.job_id) outcome.jobId ??= message.job_id;
        switch (message.type) {
          case "progress":
            onProgress?.(message.progress, message.item);
            break;
          case "result":
            outcome.results.push(message);
            break;
          case "error":
            if (message.item)
              outcome.errors.push({ ...message.error, item: message.item });
            else
              fatal = new EngineRunError(
                message.error.message,
                message.error.code,
              );
            break;
        }
      }
      if (fatal) throw fatal;
      if (outcome.results.length === 0) {
        const first = outcome.errors[0];
        if (first)
          throw new EngineRunError(first.message, first.code, first.item);
        throw new EngineRunError(
          "The engine ended without a result",
          "NO_RESULT",
        );
      }
      return outcome;
    },

    async estimate(request, { signal } = {}) {
      for await (const message of messages(transport, request, signal)) {
        if (message.type === "estimate") return message.estimate;
        if (message.type === "error")
          throw new EngineRunError(message.error.message, message.error.code);
      }
      throw new EngineRunError(
        "The engine ended without an estimate",
        "NO_RESULT",
      );
    },
  };
}
