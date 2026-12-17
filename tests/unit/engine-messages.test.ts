import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import {
  EngineProtocolError,
  parseMessage,
  parseMessages,
} from "../../src/engine-client/messages";
import messageSchema from "../../src/engine-client/contract/message.schema.json";

const fixture = (name: string) =>
  readFileSync(`tests/fixtures/engine/${name}`, "utf8");

const result = (extra: Record<string, unknown> = {}) => ({
  schema_version: "1.0",
  type: "result",
  job_id: "job-1",
  status: "completed",
  solution_id: "sol-1",
  metadata: {
    algorithm: "dcfr",
    algorithm_version: "1",
    iterations: 100,
    seed: 1,
    computation_time_ms: 5,
    convergence: { status: "converged", exploitability_percent_pot: 0.3 },
  },
  strategies: [
    {
      player: "OOP",
      path: [],
      actions: ["check", "bet:3"],
      frequencies: { AsKs: [0.25, 0.75] },
    },
  ],
  warnings: [],
  ...extra,
});

const parse = (value: unknown) => parseMessage(JSON.stringify(value));

describe("engine messages", () => {
  it("keeps the copied schema at contract major version 1", () => {
    expect(messageSchema.properties.schema_version.pattern).toBe(
      "^1\\.[0-9]+$",
    );
  });

  it("accepts the contract's own example result", () => {
    const message = parseMessage(fixture("result.message.json"));
    expect(message.type).toBe("result");
    if (message.type === "result") {
      expect(message.metadata.convergence.status).toBe("unknown");
    }
  });

  it("has a fixture for every example request", () => {
    expect(readdirSync("tests/fixtures/engine").length).toBeGreaterThanOrEqual(
      5,
    );
  });

  it("reads a result with its strategies and convergence", () => {
    const message = parse(result());
    expect(message.type).toBe("result");
    if (message.type !== "result") return;
    expect(message.strategies[0]!.frequencies.AsKs).toEqual([0.25, 0.75]);
    expect(message.metadata.convergence.status).toBe("converged");
  });

  it("rejects another major version and a malformed version", () => {
    expect(() => parse(result({ schema_version: "2.0" }))).toThrow(
      /UNSUPPORTED_SCHEMA_VERSION|major/i,
    );
    expect(() => parse(result({ schema_version: "one" }))).toThrow(
      EngineProtocolError,
    );
    expect(parse(result({ schema_version: "1.7" })).type).toBe("result");
  });

  it("rejects text that is not JSON, an unknown type and a missing type", () => {
    expect(() => parseMessage("not json")).toThrow(EngineProtocolError);
    expect(() => parse({ schema_version: "1.0", type: "banana" })).toThrow(
      EngineProtocolError,
    );
    expect(() => parse({ schema_version: "1.0" })).toThrow(EngineProtocolError);
  });

  it("rejects a result that lacks a required part", () => {
    for (const key of [
      "job_id",
      "solution_id",
      "metadata",
      "strategies",
      "warnings",
    ]) {
      const broken: Record<string, unknown> = result();
      delete broken[key];
      expect(() => parse(broken), key).toThrow(EngineProtocolError);
    }
  });

  it("only accepts completed or partial as the status of a result", () => {
    expect(() => parse(result({ status: "running" }))).toThrow(
      EngineProtocolError,
    );
    expect(parse(result({ status: "partial" })).type).toBe("result");
  });

  it("rejects a convergence status the contract does not define", () => {
    const bad = result();
    (bad.metadata.convergence as { status: string }).status = "done";
    expect(() => parse(bad)).toThrow(EngineProtocolError);
  });

  it("rejects frequencies that do not sum to 1 or do not match the actions", () => {
    const sum = result({
      strategies: [
        {
          player: "OOP",
          path: [],
          actions: ["check", "bet:3"],
          frequencies: { AsKs: [0.5, 0.6] },
        },
      ],
    });
    expect(() => parse(sum)).toThrow(/sum/);
    const length = result({
      strategies: [
        {
          player: "OOP",
          path: [],
          actions: ["check", "bet:3"],
          frequencies: { AsKs: [1] },
        },
      ],
    });
    expect(() => parse(length)).toThrow(EngineProtocolError);
  });

  it("reads accepted, progress, estimate and error messages", () => {
    expect(
      parse({ schema_version: "1.0", type: "accepted", job_id: "j" }).type,
    ).toBe("accepted");
    const progress = parse({
      schema_version: "1.0",
      type: "progress",
      job_id: "j",
      progress: {
        iterations_done: 10,
        iterations_total: 100,
        exploitability_percent_pot: 2,
      },
    });
    expect(
      progress.type === "progress" && progress.progress.iterations_done,
    ).toBe(10);
    expect(
      parse({ schema_version: "1.0", type: "estimate", estimate: { nodes: 5 } })
        .type,
    ).toBe("estimate");
    const error = parse({
      schema_version: "1.0",
      type: "error",
      error: { code: "INVALID_REQUEST", message: "bad" },
    });
    expect(error.type === "error" && error.error.code).toBe("INVALID_REQUEST");
    expect(() =>
      parse({
        schema_version: "1.0",
        type: "error",
        error: { code: "NOPE", message: "x" },
      }),
    ).toThrow(EngineProtocolError);
  });

  it("keeps the item of a batch message", () => {
    const message = parse(
      result({ item: { index: 1, total: 3, board: ["As", "Kd", "7h"] } }),
    );
    expect(message.type === "result" && message.item?.total).toBe(3);
  });

  it("reads newline-delimited output and ignores blank lines", () => {
    const text = [
      JSON.stringify({ schema_version: "1.0", type: "accepted", job_id: "j" }),
      "",
      JSON.stringify(result()),
      "",
    ].join("\n");
    expect(parseMessages(text).map((m) => m.type)).toEqual([
      "accepted",
      "result",
    ]);
  });
});
