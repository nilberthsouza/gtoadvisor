import { describe, expect, it } from "vitest";
import {
  DEFAULT_FORM,
  buildRequest,
  presetValues,
  itemLabel,
  itemRequest,
  rangeWeights,
  validateForm,
  type SolveForm,
} from "../../src/engine-client/solve-request";
import type { Strategy } from "../../src/core/ranges/strategy";

const form = (patch: Partial<SolveForm> = {}): SolveForm => ({
  ...DEFAULT_FORM,
  board: "As 7d 2c",
  ...patch,
});
const ranges = { oop: { AQs: 1, KK: 0.5 }, ip: { AKo: 1 } };

describe("presets", () => {
  it("mirrors the engine's pot and stack for each pot type", () => {
    expect(presetValues("standard", "srp", 100)).toMatchObject({
      pot: 5.5,
      stack: 97.5,
    });
    expect(presetValues("standard", "3bet", 100)).toMatchObject({
      pot: 16.5,
      stack: 92,
    });
    expect(presetValues("standard", "4bet", 100)).toMatchObject({
      pot: 44.5,
      stack: 78,
    });
  });

  it("gives the size sets of each profile", () => {
    expect(presetValues("small", "srp", 100)).toMatchObject({
      bets: [0.33],
      raises: [2.5],
    });
    expect(presetValues("standard", "srp", 100)).toMatchObject({
      bets: [0.33, 0.75],
      raises: [3],
    });
    expect(presetValues("large", "srp", 100)).toMatchObject({
      bets: [0.75, 1.25],
      raises: [3.5],
    });
  });

  it("sizes the geometric profile to reach all-in on the river", () => {
    const { bets } = presetValues("geometric", "srp", 100);
    const f = bets[0]!;
    // Three streets of betting and calling: the pot grows by (1 + 2f) each street.
    expect(5.5 * (1 + 2 * f) ** 3).toBeCloseTo(5.5 + 2 * 97.5, 1);
  });

  it("refuses a depth the pot type does not fit in", () => {
    expect(() => presetValues("standard", "4bet", 20)).toThrow(/more than/);
  });

  it("builds the pot type and the aggressor the way the engine does", () => {
    expect(presetValues("standard", "3bet", 100).previousAggressor).toBe("oop");
    expect(presetValues("standard", "srp", 100).previousAggressor).toBe("ip");
  });
});

describe("validateForm", () => {
  it("accepts the default form with a flop", () => {
    expect(validateForm(form())).toEqual([]);
  });

  it("checks the board: length, cards, repeats", () => {
    expect(validateForm(form({ board: "As 7d" }))).toEqual([
      expect.stringMatching(/board/i),
    ]);
    expect(validateForm(form({ board: "As 7d Xx" }))).toEqual([
      expect.stringMatching(/card/i),
    ]);
    expect(validateForm(form({ board: "As As 2c" }))).toEqual([
      expect.stringMatching(/twice/i),
    ]);
    expect(validateForm(form({ board: "As 7d 2c 9h 3s" }))).toEqual([]);
  });

  it("checks numbers and lists", () => {
    expect(validateForm(form({ pot: "0" })).join()).toMatch(/pot/i);
    expect(validateForm(form({ stack: "abc" })).join()).toMatch(/stack/i);
    expect(validateForm(form({ iterations: "0" })).join()).toMatch(
      /iterations/i,
    );
    expect(validateForm(form({ bets: "33, x" })).join()).toMatch(/bet/i);
    expect(validateForm(form({ target: "-1" })).join()).toMatch(/target/i);
  });

  it("needs a range for both players", () => {
    expect(validateForm(form(), { oop: {}, ip: { AA: 1 } }).join()).toMatch(
      /OOP range/,
    );
    expect(validateForm(form(), { oop: { AA: 1 }, ip: {} }).join()).toMatch(
      /IP range/,
    );
  });
});

describe("buildRequest", () => {
  it("writes every field the contract requires, with no defaults left to the engine", () => {
    const request = buildRequest(
      form({ iterations: "500", seed: "3", target: "0.3" }),
      ranges,
    );
    expect(request).toMatchObject({
      schema_version: "1.0",
      operation: "solve",
      game: {
        variant: "NLHE",
        format: "cash",
        players: 2,
        pot: 5.5,
        effective_stack: 97.5,
        rake: { percent: 0, cap: null },
      },
      configuration: {
        street: "flop",
        board: ["As", "7d", "2c"],
        oop_position: "BB",
        ip_position: "BTN",
        previous_aggressor: "ip",
        iterations: 500,
        seed: 3,
        target_exploitability_percent_pot: 0.3,
        ranges,
      },
    });
  });

  it("gives one betting description per street to the river", () => {
    const flop = buildRequest(form(), ranges).configuration as {
      streets: unknown[];
    };
    expect(flop.streets).toHaveLength(3);
    const turn = buildRequest(form({ board: "As 7d 2c 9h" }), ranges)
      .configuration as {
      street: string;
      streets: unknown[];
    };
    expect(turn.street).toBe("turn");
    expect(turn.streets).toHaveLength(2);
    const river = buildRequest(form({ board: "As 7d 2c 9h 3s" }), ranges)
      .configuration as {
      streets: unknown[];
    };
    expect(river.streets).toHaveLength(1);
  });

  it("turns the size lists into bet and raise sizes by aggression depth", () => {
    const { streets } = buildRequest(
      form({ bets: "33, 75", raises: "3" }),
      ranges,
    ).configuration as {
      streets: { oop: { sizes: unknown[][]; max_aggressions: number } }[];
    };
    expect(streets[0]!.oop.sizes).toEqual([
      [{ pot_fraction: 0.33 }, { pot_fraction: 0.75 }],
      [{ multiple: 3 }],
    ]);
  });

  it("marks a dry run and leaves the solve fields out of it", () => {
    const { configuration } = buildRequest(form(), ranges, {
      dryRun: true,
    }) as {
      configuration: Record<string, unknown>;
    };
    expect(configuration.dry_run).toBe(true);
    expect(configuration).not.toHaveProperty("iterations");
    expect(configuration).not.toHaveProperty("seed");
  });

  it("states the rake and the memory budget", () => {
    const request = buildRequest(
      form({ rake: "5", memoryMb: "300" }),
      ranges,
    ) as {
      game: { rake: unknown };
      configuration: { memory_budget_mb: number };
    };
    expect(request.game.rake).toEqual({ percent: 5, cap: null });
    expect(request.configuration.memory_budget_mb).toBe(300);
  });

  it("throws on an invalid form instead of sending it", () => {
    expect(() => buildRequest(form({ board: "As" }), ranges)).toThrow();
  });
});

describe("batches", () => {
  it("carries a list of boards in the batch and leaves the single board empty", () => {
    const { configuration } = buildRequest(
      form({
        board: "",
        batchMode: "boards",
        batchValues: "As 7d 2c\nKh Qd 5s\n",
      }),
      ranges,
    ) as { configuration: Record<string, unknown> };
    expect(configuration.batch).toEqual({
      boards: {
        list: [
          ["As", "7d", "2c"],
          ["Kh", "Qd", "5s"],
        ],
      },
    });
    expect(configuration.board).toEqual([]);
    expect(configuration.street).toBe("flop");
  });

  it("sweeps one value", () => {
    const stacks = buildRequest(
      form({ batchMode: "stacks", batchValues: "40, 100" }),
      ranges,
    ) as {
      configuration: { batch: unknown };
    };
    expect(stacks.configuration.batch).toEqual({
      sweep: { effective_stack: [40, 100] },
    });
    const rake = buildRequest(
      form({ batchMode: "rake", batchValues: "0, 5" }),
      ranges,
    ) as {
      configuration: { batch: unknown };
    };
    expect(rake.configuration.batch).toEqual({
      sweep: { rake_percent: [0, 5] },
    });
  });

  it("checks the list: empty, malformed, mixed street lengths, too many", () => {
    const check = (patch: Partial<SolveForm>) =>
      validateForm(form({ batchMode: "boards", ...patch }));
    expect(check({ batchValues: "" }).join()).toMatch(/at least one board/i);
    expect(check({ batchValues: "As 7d 2c\nKh Qd" }).join()).toMatch(/Board 2/);
    expect(check({ batchValues: "As 7d 2c\nKh Qd 5s 9c" }).join()).toMatch(
      /same number of cards/,
    );
    const many = Array.from({ length: 201 }, () => "As 7d 2c").join("\n");
    expect(check({ batchValues: many }).join()).toMatch(/at most 200/);
    expect(
      validateForm(form({ batchMode: "stacks", batchValues: "x" })).join(),
    ).toMatch(/sweep/);
    expect(
      validateForm(form({ batchMode: "rake", batchValues: "0, 120" })).join(),
    ).toMatch(/sweep/);
  });

  it("estimates a batch of boards on its first board", () => {
    const { configuration } = buildRequest(
      form({ batchMode: "boards", batchValues: "As 7d 2c\nKh Qd 5s" }),
      ranges,
      { dryRun: true },
    ) as { configuration: Record<string, unknown> };
    expect(configuration.board).toEqual(["As", "7d", "2c"]);
    expect(configuration).not.toHaveProperty("batch");
  });
});

describe("batch items", () => {
  it("names an item by its board or its swept value", () => {
    expect(itemLabel({ index: 0, total: 2, board: ["As", "7d", "2c"] })).toBe(
      "As 7d 2c",
    );
    expect(
      itemLabel({
        index: 0,
        total: 2,
        parameter: "effective_stack",
        value: 40,
      }),
    ).toBe("40 bb deep");
    expect(
      itemLabel({ index: 1, total: 2, parameter: "rake_percent", value: 5 }),
    ).toBe("5% rake");
  });

  it("turns an item back into the single request that makes it", () => {
    const request = buildRequest(
      form({ batchMode: "boards", batchValues: "As 7d 2c\nKh Qd 5s" }),
      ranges,
    );
    const item = itemRequest(request, {
      index: 1,
      total: 2,
      board: ["Kh", "Qd", "5s"],
    }) as {
      configuration: Record<string, unknown>;
    };
    expect(item.configuration.board).toEqual(["Kh", "Qd", "5s"]);
    expect(item.configuration).not.toHaveProperty("batch");
    const stacks = buildRequest(
      form({ batchMode: "stacks", batchValues: "40, 100" }),
      ranges,
    );
    const deep = itemRequest(stacks, {
      index: 1,
      total: 2,
      parameter: "effective_stack",
      value: 100,
    }) as {
      game: { effective_stack: number };
    };
    expect(deep.game.effective_stack).toBe(100);
    expect(
      (stacks as { game: { effective_stack: number } }).game.effective_stack,
    ).toBe(97.5);
    expect(itemRequest(request, undefined)).toBe(request);
  });
});

describe("EV nodes", () => {
  it("asks for EV at the root, after a check and after each bet size", () => {
    const { configuration } = buildRequest(
      form({ bets: "33, 75" }),
      ranges,
    ) as {
      configuration: { nodes: { path: string[]; ev: boolean }[] };
    };
    expect(configuration.nodes).toEqual([
      { path: [], ev: true },
      { path: ["check"], ev: true },
      { path: ["bet:1.815"], ev: true },
      { path: ["bet:4.125"], ev: true },
    ]);
  });

  it("leaves the nodes out when EV is not wanted, and out of a dry run", () => {
    const off = buildRequest(form({ reportEv: false }), ranges) as {
      configuration: object;
    };
    expect(off.configuration).not.toHaveProperty("nodes");
    const dry = buildRequest(form(), ranges, { dryRun: true }) as {
      configuration: object;
    };
    expect(dry.configuration).not.toHaveProperty("nodes");
  });
});

describe("rangeWeights", () => {
  const strategy: Strategy = {
    actions: [
      { id: "fold", kind: "fold" },
      { id: "raise", kind: "raise", sizeBb: 3 },
      { id: "call", kind: "call" },
    ],
    hands: {
      AA: { fold: 0, raise: 1, call: 0 },
      KQs: { fold: 0.4, raise: 0.1, call: 0.5 },
      "72o": { fold: 1, raise: 0, call: 0 },
    },
  };

  it("weights a hand by how often it does not fold", () => {
    const weights = rangeWeights(strategy);
    expect(weights.AA).toBe(1);
    expect(weights.KQs).toBeCloseTo(0.6, 9);
  });

  it("leaves out hands that always fold", () => {
    expect(rangeWeights(strategy)).not.toHaveProperty("72o");
  });
});
