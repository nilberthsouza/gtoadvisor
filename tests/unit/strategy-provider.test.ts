import { describe, expect, it } from "vitest";
import { describeProvenance } from "../../src/core/solutions/provenance";
import { createManualProvider } from "../../src/services/strategy-provider";
import { sampleProvider } from "../../src/services/sample-strategies";

describe("strategy providers", () => {
  it("labels manual strategies as custom, never as solver output", async () => {
    const [loaded] = await createManualProvider([
      { id: "m", name: "Mine", data: { actions: [{ id: "f", kind: "fold" }], hands: {} } },
    ]).load();
    expect(describeProvenance(loaded!.provenance)).toMatchObject({
      classification: "Custom strategy",
      isSolverSolution: false,
      notices: [],
    });
  });

  it("refuses invalid data and says which strategy", async () => {
    const provider = createManualProvider([{ id: "x", name: "Broken", data: { actions: [] } }]);
    await expect(provider.load()).rejects.toThrow("Broken");
  });

  it("ships valid samples, all labelled as sample data", async () => {
    const samples = await sampleProvider.load();
    expect(samples.length).toBeGreaterThanOrEqual(2);
    for (const sample of samples) {
      const provenance = describeProvenance(sample.provenance);
      expect(provenance.notices).toContain("Sample data");
      expect(provenance.isSolverSolution).toBe(false);
      expect(sample.name).toMatch(/^Sample: /);
    }
  });
});
