import { describe, expect, it } from "vitest";
import {
  combosOf,
  HAND_CLASSES,
  handClassOf,
  handKind,
  isCombo,
  isHandClass,
  MATRIX,
  TOTAL_COMBOS,
} from "../../src/core/ranges/hands";

describe("starting hands", () => {
  it("has 169 classes: 13 pairs, 78 suited and 78 offsuit", () => {
    expect(new Set(HAND_CLASSES).size).toBe(169);
    const count = (kind: string) => HAND_CLASSES.filter((h) => handKind(h) === kind).length;
    expect([count("pair"), count("suited"), count("offsuit")]).toEqual([13, 78, 78]);
  });

  it("has 1326 distinct combos", () => {
    const combos = HAND_CLASSES.flatMap(combosOf);
    expect(combos).toHaveLength(TOTAL_COMBOS);
    expect(new Set(combos).size).toBe(1326);
  });

  it("gives each class its combos", () => {
    expect(combosOf("AA")).toEqual(["AsAh", "AsAd", "AsAc", "AhAd", "AhAc", "AdAc"]);
    expect(combosOf("AKs")).toEqual(["AsKs", "AhKh", "AdKd", "AcKc"]);
    expect(combosOf("AKo")).toHaveLength(12);
    expect(combosOf("AKo")).toContain("AsKh");
    expect(combosOf("AKo")).not.toContain("AsKs");
  });

  it("lays out pairs on the diagonal, suited above and offsuit below", () => {
    expect(MATRIX).toHaveLength(13);
    expect(MATRIX.every((row) => row.length === 13)).toBe(true);
    expect([MATRIX[0]![0], MATRIX[0]![1], MATRIX[1]![0], MATRIX[12]![12]]).toEqual([
      "AA",
      "AKs",
      "AKo",
      "22",
    ]);
    expect(MATRIX.flat()).toEqual(HAND_CLASSES);
  });

  it("recognizes only canonical names", () => {
    expect(["AA", "72o", "T9s"].every(isHandClass)).toBe(true);
    expect(["KAs", "AAs", "AK", "aks", "A1s", ""].some(isHandClass)).toBe(false);
    expect(["AsKs", "AhAd"].every(isCombo)).toBe(true);
    // Reversed, repeated card, unknown suit, wrong suit order within a pair.
    expect(["KsAs", "AsAs", "AxKs", "AhAs"].some(isCombo)).toBe(false);
  });

  it("maps a combo to its class", () => {
    expect([handClassOf("AsKs"), handClassOf("AsKh"), handClassOf("7d7c")]).toEqual([
      "AKs",
      "AKo",
      "77",
    ]);
  });
});
