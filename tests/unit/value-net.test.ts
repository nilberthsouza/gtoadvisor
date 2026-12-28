import { describe, expect, it, vi } from "vitest";
import { combosOf } from "../../src/core/ranges/hands";
import { DEFAULT_FORM } from "../../src/engine-client/solve-request";
import {
  comboIndex,
  createValueNetClient,
  spotFromForm,
  summarizePrediction,
} from "../../src/engine-client/value-net";

const river = { ...DEFAULT_FORM, board: "2c 7d 9h Ts 3d", pot: "10", stack: "40", bets: "50, 100" };

describe("value net spot", () => {
  it("indexes combos as the model does: hi*(hi-1)/2+lo over rank*4+suit, ranks 2..A, suits cdhs", () => {
    expect(comboIndex("3c2c")).toBe(6); // cards 4 and 0: 4*3/2+0
    expect(comboIndex("2c3c")).toBe(6); // either order
    expect(comboIndex("AsKs")).toBe(1322); // 51*50/2 + 47
  });

  it("expands hand classes to combos, drops blocked ones and turns percent bets into fractions", () => {
    const spot = spotFromForm(river, { oop: { AKs: 1, QQ: 0.5 }, ip: { JJ: 1 } });
    expect(spot.board).toEqual(["2c", "7d", "9h", "Ts", "3d"]);
    expect(spot.bet_sizes).toEqual([0.5, 1]);
    expect(spot.pot).toBe(10);
    expect(spot.stacks_effective).toBe(40);
    expect(spot.range_oop).toHaveLength(1326);
    expect(spot.range_oop.reduce((a, b) => a + b, 0)).toBeCloseTo(4 + 6 * 0.5);
    expect(spot.range_ip.reduce((a, b) => a + b, 0)).toBe(6);
  });

  it("zeroes combos that use a board card", () => {
    const spot = spotFromForm(river, { oop: { "22": 1 }, ip: { "99": 1 } });
    expect(spot.range_oop.reduce((a, b) => a + b, 0)).toBe(3); // 2c is on the board
    expect(spot.range_ip.reduce((a, b) => a + b, 0)).toBe(3);
  });

  it("refuses what the model cannot take", () => {
    expect(() => spotFromForm({ ...river, board: "2c 7d 9h" }, { oop: { AA: 1 }, ip: { KK: 1 } })).toThrow(/river/i);
    expect(() => spotFromForm(river, { oop: {}, ip: { KK: 1 } })).toThrow(/range/i);
    expect(() => spotFromForm({ ...river, bets: "10, 20, 30, 40, 50" }, { oop: { AA: 1 }, ip: { KK: 1 } })).toThrow(/4 bet/i);
  });
});

describe("value net summary", () => {
  it("averages by range weight and by hand class, in fractions of the pot", () => {
    const spot = spotFromForm(river, { oop: { QQ: 1, AKs: 1 }, ip: { JJ: 1 } });
    const cfv_oop = new Array<number>(1326).fill(0);
    const cfv_ip = new Array<number>(1326).fill(0);
    for (const c of combosOf("QQ")) cfv_oop[comboIndex(c)] = 0.8;
    for (const c of combosOf("AKs")) cfv_oop[comboIndex(c)] = 0.2;
    for (const c of combosOf("JJ")) cfv_ip[comboIndex(c)] = 0.4;
    const s = summarizePrediction(spot, { cfv_oop, cfv_ip });
    expect(s.oop.average).toBeCloseTo((6 * 0.8 + 4 * 0.2) / 10, 5);
    expect(s.ip.average).toBeCloseTo(0.4, 5);
    expect(s.oop.hands[0]).toMatchObject({ hand: "QQ" });
    expect(s.oop.hands[0]!.value).toBeCloseTo(0.8, 5);
  });
});

describe("value net client", () => {
  it("is unavailable outside the desktop and says so", async () => {
    const client = createValueNetClient(undefined);
    expect(await client.status()).toBeNull();
    await expect(client.predict(spotFromForm(river, { oop: { QQ: 1 }, ip: { JJ: 1 } }))).rejects.toThrow(/desktop/i);
  });

  it("calls the desktop commands", async () => {
    const invoke = vi.fn(async (command: string) =>
      command === "value_net_status"
        ? { path: "C:/app/value-net/model.onnx", sha256: "ab", version: "v0.4", street: "river", warning: "w" }
        : { cfv_oop: new Array(1326).fill(0), cfv_ip: new Array(1326).fill(0) },
    );
    const client = createValueNetClient(invoke);
    expect((await client.status())?.version).toBe("v0.4");
    const out = await client.predict(spotFromForm(river, { oop: { QQ: 1 }, ip: { JJ: 1 } }));
    expect(out.cfv_oop).toHaveLength(1326);
    expect(invoke).toHaveBeenCalledWith("value_net_predict", expect.objectContaining({ spot: expect.any(Object) }));
  });
});
