import { describe, expect, it, vi } from "vitest";
import {
  categoryStats,
  createHistory,
  draftFrom,
  removeAction,
  resizeAction,
  setLocked,
  undo,
} from "../../src/core/ranges/editor";
import { spotWarnings } from "../../src/core/ranges/spot";
import { createRangeClient } from "../../src/database/ranges";
import stored from "../fixtures/range.json";

const history = () =>
  createHistory(
    draftFrom({
      actions: [
        { id: "fold", kind: "fold" },
        { id: "raise2.5", kind: "raise", sizeBb: 2.5 },
      ],
      hands: { AA: { fold: 0.25, "raise2.5": 0.75 } },
    }),
  );

describe("removing and resizing actions", () => {
  it("gives the removed share to fold, in one undo step", () => {
    const next = removeAction(history(), "raise2.5");
    expect(next.present.actions.map((a) => a.id)).toEqual(["fold"]);
    expect(next.present.combos.AsAh).toEqual({ fold: 1 });
    expect(undo(next).present.combos.AsAh).toEqual({ fold: 0.25, "raise2.5": 0.75 });
  });

  it("gives it to the first other action when fold itself is removed", () => {
    expect(removeAction(history(), "fold").present.combos.AsAh).toEqual({ "raise2.5": 1 });
  });

  it("keeps the frequencies when the size changes", () => {
    const next = resizeAction(history(), "raise2.5", 3);
    expect(next.present.actions[1]).toEqual({ id: "raise3", kind: "raise", sizeBb: 3 });
    expect(next.present.combos.AsAh).toEqual({ fold: 0.25, raise3: 0.75 });
  });

  it("changes nothing while a locked combo uses the action", () => {
    const locked = setLocked(history(), ["AsAh"], true);
    expect(removeAction(locked, "raise2.5")).toBe(locked);
    expect(resizeAction(locked, "raise2.5", 3)).toBe(locked);
  });
});

describe("statistics and spot warnings", () => {
  it("counts combos with data per category", () => {
    const rows = categoryStats(history().present);
    expect(rows.find((r) => r.category === "pairs")).toMatchObject({ known: 6, total: 78 });
    expect(rows.find((r) => r.category === "suited")).toMatchObject({ known: 0, total: 312 });
  });

  it("warns about a different or missing position and stack", () => {
    const btn = { position: "BTN" as const, stackBb: 100 };
    const none = { position: null, stackBb: null };
    expect(spotWarnings(btn, btn)).toEqual([]);
    expect(spotWarnings(none, none)).toEqual([]);
    expect(spotWarnings(btn, { position: "CO", stackBb: 40 })).toEqual([
      "Position differs: your range is BTN, the reference is CO.",
      "Stack differs: your range is 100 bb, the reference is 40 bb.",
    ]);
    expect(spotWarnings(none, btn)).toEqual([
      "Position not specified for your range; the reference is BTN.",
      "Stack not specified for your range; the reference is 100 bb.",
    ]);
  });
});

describe("range client: locks and overwriting", () => {
  it("reads locks and sends them back on update", async () => {
    const list = createRangeClient(async () => [{ ...stored, locks: ["AsAh"] }]);
    const [range] = (await list.list()).strategies;
    expect(range!.locks).toEqual(["AsAh"]);
    const invoke = vi.fn(async () => null);
    await createRangeClient(invoke).update(range!);
    expect(invoke).toHaveBeenCalledWith("update_range", {
      range: expect.objectContaining({ id: "r1", locks: ["AsAh"] }),
    });
  });

  it("leaves out a range with a lock on an unknown combo", async () => {
    const client = createRangeClient(async () => [{ ...stored, locks: ["ZZ"] }]);
    expect((await client.list()).problems).toHaveLength(1);
  });
});
