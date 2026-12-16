import { describe, expect, it, vi } from "vitest";
import { createTrainingClient } from "../../src/database/training";

const config = { seed: 7, rng: "off", spot: "BTN vs CO" };
const decision = {
  id: "d1",
  sessionId: "s1",
  handNumber: 1,
  branch: 0,
  sequence: 0,
  nodePath: "flop:villain:check",
  selectedAction: "bet4",
  score: 0.8,
};

describe("training client", () => {
  it("sends each command with the names Rust expects", async () => {
    const invoke = vi.fn().mockResolvedValue(undefined);
    const client = createTrainingClient(invoke);
    await client.start("s1", { seed: 7, rng: "off", spot: "x" });
    await client.finish("s1");
    expect(invoke).toHaveBeenNthCalledWith(1, "start_training_session", {
      session: { id: "s1", configuration: { seed: 7, rng: "off", spot: "x" } },
    });
    expect(invoke).toHaveBeenNthCalledWith(2, "finish_training_session", {
      id: "s1",
    });
  });

  it("returns null when there is nothing to resume", async () => {
    const client = createTrainingClient(async () => null);
    expect(await client.open()).toBeNull();
  });

  it("reads back an open session", async () => {
    const stored = {
      id: "s1",
      startedAt: "2026-12-16T00:00:00Z",
      configuration: config,
      totalHands: 1,
      decisions: [decision],
    };
    expect(await createTrainingClient(async () => stored).open()).toEqual(
      stored,
    );
  });

  it("rejects data that does not look like a session", async () => {
    await expect(
      createTrainingClient(async () => ({ id: 1 })).open(),
    ).rejects.toThrow(/Invalid/);
    const bad = {
      id: "s",
      startedAt: "t",
      configuration: config,
      totalHands: 0,
      decisions: [{}],
    };
    await expect(createTrainingClient(async () => bad).open()).rejects.toThrow(
      /Invalid/,
    );
  });
});
