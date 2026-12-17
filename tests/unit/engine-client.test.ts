import { describe, expect, it, vi } from "vitest";
import {
  createEngineClient,
  isConverged,
  EngineRunError,
} from "../../src/engine-client/client";
import { createMockTransport } from "../../src/engine-client/mock";
import { EngineProtocolError } from "../../src/engine-client/messages";

const request = { schema_version: "1.0", operation: "solve" };

describe("engine client", () => {
  it("returns the job, its progress and its result", async () => {
    const client = createEngineClient(
      createMockTransport({ iterations: 100, steps: 4 }),
    );
    const onProgress = vi.fn();
    const outcome = await client.solve(request, { onProgress });
    expect(outcome.jobId).toBe("mock-job");
    expect(onProgress).toHaveBeenCalledTimes(4);
    expect(onProgress.mock.calls.at(-1)![0].iterations_done).toBe(100);
    expect(outcome.results).toHaveLength(1);
    expect(outcome.results[0]!.metadata.iterations).toBe(100);
  });

  it("calls a result converged only when the engine says so", async () => {
    for (const [status, expected] of [
      ["converged", true],
      ["not_converged", false],
      ["unknown", false],
    ] as const) {
      const outcome = await createEngineClient(
        createMockTransport({ convergence: status }),
      ).solve(request);
      expect(isConverged(outcome.results[0]!)).toBe(expected);
    }
  });

  it("never calls a partial result converged", async () => {
    const outcome = await createEngineClient(
      createMockTransport({ convergence: "converged", partial: true }),
    ).solve(request);
    expect(outcome.results[0]!.status).toBe("partial");
    expect(isConverged(outcome.results[0]!)).toBe(false);
  });

  it("rejects an engine of another major version", async () => {
    const client = createEngineClient(
      createMockTransport({ schemaVersion: "2.0" }),
    );
    await expect(client.solve(request)).rejects.toThrow(EngineProtocolError);
  });

  it("surfaces an error message with its code", async () => {
    const client = createEngineClient(
      createMockTransport({
        error: { code: "INSUFFICIENT_MEMORY", message: "too big" },
      }),
    );
    const failure = await client.solve(request).catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(EngineRunError);
    expect((failure as EngineRunError).code).toBe("INSUFFICIENT_MEMORY");
  });

  it("fails when the stream ends without a result", async () => {
    const client = createEngineClient(createMockTransport({ truncate: true }));
    await expect(client.solve(request)).rejects.toThrow(/without a result/);
  });

  it("keeps a batch together and reports a failed item without losing the rest", async () => {
    const client = createEngineClient(
      createMockTransport({ batch: 3, failItem: 1 }),
    );
    const outcome = await client.solve(request);
    expect(outcome.results.map((r) => r.item?.index)).toEqual([0, 2]);
    expect(outcome.errors).toHaveLength(1);
    expect(outcome.errors[0]!.item?.index).toBe(1);
  });

  it("stops reading when it is cancelled", async () => {
    const controller = new AbortController();
    const client = createEngineClient(createMockTransport({ steps: 50 }));
    const run = client.solve(request, {
      signal: controller.signal,
      onProgress: () => controller.abort(),
    });
    await expect(run).rejects.toThrow(/cancel/i);
  });

  it("estimates a spot without solving it", async () => {
    const client = createEngineClient(
      createMockTransport({ estimate: { nodes: 1234 } }),
    );
    expect(await client.estimate(request)).toEqual({ nodes: 1234 });
  });
});
