import { describe, expect, it } from "vitest";
import { buildStrategy } from "../../src/services/built-strategy";
import { createRangeClient } from "../../src/database/ranges";
import { vi } from "vitest";

const strategy = {
  actions: [{ id: "fold", kind: "fold" as const }],
  hands: { AA: { fold: 1 } },
};

describe("buildStrategy", () => {
  it("makes a custom strategy with a trimmed name and a comma stack", () => {
    const result = buildStrategy("x", { name: " Mine ", position: "BTN", stack: "12,5" }, strategy);
    expect(result).toMatchObject({
      ok: true,
      loaded: {
        name: "Mine",
        position: "BTN",
        stackBb: 12.5,
        provenance: {
          origin: "user_created",
          classification: "custom_strategy",
        },
      },
    });
  });

  it("refuses a missing name and a bad stack", () => {
    expect(buildStrategy("x", { name: " ", position: "", stack: "" }, strategy).ok).toBe(false);
    expect(buildStrategy("x", { name: "a", position: "", stack: "0" }, strategy).ok).toBe(false);
  });

  it("sends the origin to the backend", async () => {
    const invoke = vi.fn(async () => null);
    const result = buildStrategy("x", { name: "a", position: "", stack: "" }, strategy);
    if (!result.ok) throw new Error("expected ok");
    await createRangeClient(invoke).save(result.loaded);
    expect(invoke).toHaveBeenCalledWith("save_range", {
      range: expect.objectContaining({ origin: "user_created" }),
    });
  });
});
