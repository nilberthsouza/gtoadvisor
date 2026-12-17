import { describe, expect, it, vi } from "vitest";
import { createEngineClient } from "../../src/engine-client/client";
import { createTauriTransport } from "../../src/engine-client/tauri";

const accepted = JSON.stringify({
  schema_version: "1.0",
  type: "accepted",
  job_id: "j",
});
const result = JSON.stringify({
  schema_version: "1.0",
  type: "result",
  job_id: "j",
  status: "completed",
  solution_id: "s",
  metadata: {
    algorithm: "dcfr",
    algorithm_version: "1",
    iterations: 1,
    seed: 1,
    computation_time_ms: 1,
    convergence: { status: "unknown" },
  },
  strategies: [],
  warnings: [],
});

describe("desktop transport", () => {
  it("sends the request to engine_run and reads the lines back", async () => {
    const invoke = vi.fn().mockResolvedValue([accepted, result]);
    const outcome = await createEngineClient(
      createTauriTransport(invoke),
    ).solve({ a: 1 });
    expect(invoke).toHaveBeenCalledWith("engine_run", { request: { a: 1 } });
    expect(outcome.jobId).toBe("j");
    expect(outcome.results).toHaveLength(1);
  });

  it("refuses an answer that is not a list of lines", async () => {
    const client = createEngineClient(
      createTauriTransport(async () => ({ nope: true })),
    );
    await expect(client.solve({})).rejects.toThrow(/Invalid engine output/);
  });

  it("passes on a failure to start the engine", async () => {
    const client = createEngineClient(
      createTauriTransport(async () => {
        throw "cannot start the engine: gtoadvisor-engine";
      }),
    );
    await expect(client.solve({})).rejects.toBe(
      "cannot start the engine: gtoadvisor-engine",
    );
  });
});
