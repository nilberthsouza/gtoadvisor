import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_CONFIGURATION,
  duplicateDrill,
  filterDrills,
  normalizeTags,
  sortDrills,
  type Drill,
} from "../../src/core/drills/drill";
import { exportDrills, importDrills } from "../../src/core/drills/exchange";
import { createDrillClient, createMemoryDrills } from "../../src/database/drills";
import { createTrainingClient } from "../../src/database/training";

const drill = (id: string, tags: string[], patch: Partial<Drill> = {}): Drill => ({
  id,
  name: id,
  description: "",
  configuration: { ...DEFAULT_CONFIGURATION, seed: 7 },
  tags: tags.map((name) => ({ name, color: "blue" })),
  handsPlayed: 0,
  averageScore: null,
  ...patch,
});

const drills = [drill("b", ["river", "3bet"]), drill("a", ["river"], { handsPlayed: 5 })];
const ids = (list: Drill[]) => list.map(({ id }) => id);

describe("drills", () => {
  it("AT-R1-1: ALL keeps only drills holding every chosen tag", () => {
    const filter = { search: "", tags: ["river", "3BET"], match: "all" as const };
    expect(ids(filterDrills(drills, filter))).toEqual(["b"]);
  });

  it("AT-R1-2: ANY keeps drills holding at least one", () => {
    const filter = { search: "", tags: ["river", "3bet"], match: "any" as const };
    expect(ids(filterDrills(drills, filter))).toEqual(["b", "a"]);
  });

  it("AT-R1-3: a duplicate is independent of its source", () => {
    const copy = duplicateDrill(drills[0]!, "c");
    copy.tags[0]!.name = "changed";
    copy.configuration.seed = 1;
    expect(drills[0]!.tags[0]!.name).toBe("river");
    expect(drills[0]!.configuration.seed).toBe(7);
  });

  it("AT-R1-4: export then import reproduces configuration and tags, with new ids", () => {
    const result = importDrills(exportDrills(drills), () => "new");
    expect(result.ok && result.drills.map((d) => [d.name, d.configuration, d.tags])).toEqual(
      drills.map((d) => [d.name, d.configuration, d.tags]),
    );
    expect(result.ok && result.drills[0]!.id).toBe("new");
  });

  it("AT-R1-5: the order persists", async () => {
    const client = createMemoryDrills(drills);
    await client.reorder(["a", "b"]);
    expect(ids(await client.list())).toEqual(["a", "b"]);
  });

  it("refuses a whole import with anything invalid", () => {
    const text = exportDrills(drills).replace('"off"', '"sometimes"');
    expect(importDrills(text, () => "x")).toMatchObject({ ok: false });
    for (const bad of ["{", "null", "{}", '{"format":"gtoadvisor.drills","version":2}']) {
      expect(importDrills(bad, () => "x").ok).toBe(false);
    }
  });

  it("sorts without changing the list and merges tags that differ only in case", () => {
    expect(ids(sortDrills(drills, "name"))).toEqual(["a", "b"]);
    expect(ids(sortDrills(drills, "hands"))).toEqual(["a", "b"]);
    expect(ids(drills)).toEqual(["b", "a"]);
    const tags = normalizeTags([
      { name: " River ", color: "red" },
      { name: "river", color: "blue" },
      { name: " ", color: "red" },
    ]);
    expect(tags).toEqual([{ name: "river", color: "blue" }]);
  });

  it("speaks to the backend with the drill format and validates the answers", async () => {
    const invoke = vi.fn(async (command: string): Promise<unknown> =>
      command === "list_drills" ? [{ id: "a" }] : undefined,
    );
    const client = createDrillClient(invoke);
    await expect(client.list()).rejects.toThrow("Invalid drill");
    await client.save([drills[0]!]);
    expect(invoke).toHaveBeenLastCalledWith("save_drills", {
      drills: [expect.objectContaining({ id: "b", format: DEFAULT_CONFIGURATION.spot })],
    });
  });

  it("links a session to the drill being played", async () => {
    const invoke = vi.fn(async () => undefined);
    await createTrainingClient(invoke).start("s", {
      seed: 1,
      rng: "off",
      spot: "x",
      drill: { id: "d1", name: "River" },
    });
    expect(invoke).toHaveBeenCalledWith("start_training_session", {
      session: expect.objectContaining({ id: "s", drillId: "d1" }),
    });
  });
});
