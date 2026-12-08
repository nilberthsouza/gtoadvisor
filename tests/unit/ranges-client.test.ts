import { describe, expect, it, vi } from "vitest";
import { createRangeClient } from "../../src/database/ranges";
import newRange from "../fixtures/range-new.json";
import stored from "../fixtures/range.json";

const client = (result: unknown) => {
  const invoke = vi.fn(async () => result);
  return { invoke, ranges: createRangeClient(invoke) };
};

describe("range client", () => {
  it("lists stored ranges as strategies with their provenance and spot", async () => {
    const { invoke, ranges } = client([stored]);
    const { strategies, problems } = await ranges.list();
    expect(invoke).toHaveBeenCalledWith("list_ranges");
    expect(problems).toEqual([]);
    expect(strategies).toMatchObject([
      {
        id: "r1",
        name: "Button open",
        position: "BTN",
        stackBb: 100,
        provenance: { origin: "imported", classification: "imported_reference", isSample: false },
      },
    ]);
    expect(strategies[0]!.strategy.hands.AA).toEqual({ fold: 0, "raise2.5": 1 });
  });

  it("leaves out an invalid stored range and says which", async () => {
    const broken = { ...stored, id: "r2", name: "Broken", hands: { AA: { fold: 0.5 } } };
    const { strategies, problems } = await client([stored, broken]).ranges.list();
    expect(strategies.map((s) => s.id)).toEqual(["r1"]);
    expect(problems).toEqual([expect.stringContaining("Broken")]);
  });

  it.each([
    ["not a list", {}],
    ["missing name", [{ ...stored, name: undefined }]],
    ["unknown position", [{ ...stored, position: "DEALER" }]],
    ["illegal provenance", [{ ...stored, classification: "solver_output" }]],
  ])("rejects %s from the backend", async (_, result) => {
    await expect(client(result).ranges.list()).rejects.toThrow("Invalid range list");
  });

  it("saves in the shape the backend expects", async () => {
    const { ranges: reader } = client([stored]);
    const [strategy] = (await reader.list()).strategies;
    const { invoke, ranges } = client(null);
    await ranges.save(strategy!);
    expect(invoke).toHaveBeenCalledWith("save_range", { range: newRange });
  });

  it("deletes by id", async () => {
    const { invoke, ranges } = client(null);
    await ranges.remove("r1");
    expect(invoke).toHaveBeenCalledWith("delete_range", { id: "r1" });
  });
});
