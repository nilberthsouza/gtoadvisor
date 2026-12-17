import { describe, expect, it } from "vitest";
import {
  compareHands,
  evaluate,
  settleShowdown,
} from "../../../src/core/training/showdown";

const cards = (text: string) => text.split(" ");
const score = (text: string) => evaluate(cards(text));

describe("evaluate", () => {
  it("names every category", () => {
    expect(score("As Ks Qs Js Ts").category).toBe("straightFlush");
    expect(score("9h 9s 9d 9c 2s").category).toBe("fourOfAKind");
    expect(score("9h 9s 9d 2c 2s").category).toBe("fullHouse");
    expect(score("As 8s 6s 4s 2s").category).toBe("flush");
    expect(score("9h 8s 7d 6c 5s").category).toBe("straight");
    expect(score("9h 9s 9d Kc 2s").category).toBe("threeOfAKind");
    expect(score("9h 9s 2d 2c As").category).toBe("twoPair");
    expect(score("9h 9s Kd 2c As").category).toBe("pair");
    expect(score("Jh 9s Kd 2c As").category).toBe("highCard");
  });

  it("ranks the categories in order", () => {
    const order = [
      "Jh 9s Kd 2c As",
      "9h 9s Kd 2c As",
      "9h 9s 2d 2c As",
      "9h 9s 9d Kc 2s",
      "9h 8s 7d 6c 5s",
      "As 8s 6s 4s 2s",
      "9h 9s 9d 2c 2s",
      "9h 9s 9d 9c 2s",
      "As Ks Qs Js Ts",
    ];
    for (let i = 1; i < order.length; i++) {
      expect(
        compareHands(cards(order[i]!), cards(order[i - 1]!)),
      ).toBeGreaterThan(0);
    }
  });

  it("breaks ties with kickers", () => {
    expect(
      compareHands(cards("Ah Ad Ks 5c 3d"), cards("Ac As Qs 5h 3c")),
    ).toBeGreaterThan(0);
    expect(
      compareHands(cards("Ah Ad Ks 5c 3d"), cards("Ac As Ks 5h 2c")),
    ).toBeGreaterThan(0);
    expect(
      compareHands(cards("Kh Kd Qs Qc 3d"), cards("Kc Ks Qh Qd 2c")),
    ).toBeGreaterThan(0);
  });

  it("treats the wheel as the lowest straight", () => {
    expect(score("Ah 2s 3d 4c 5s").category).toBe("straight");
    expect(
      compareHands(cards("2h 3s 4d 5c 6s"), cards("Ah 2s 3d 4c 5s")),
    ).toBeGreaterThan(0);
    expect(score("As 2s 3s 4s 5s").category).toBe("straightFlush");
  });

  it("does not wrap a straight around the ace", () => {
    expect(score("Qh Ks As 2d 3c").category).not.toBe("straight");
  });

  it("picks the best five of seven", () => {
    expect(score("Ah Kh 2h 7h 9h 2c 2d").category).toBe("flush");
    expect(score("Ah Ad Ac Ks Kd 2c 2d").category).toBe("fullHouse");
    expect(score("Ah Ad Ac 2s 2d 2c 9d").category).toBe("fullHouse");
    expect(score("9h 9s Kd Kc Ad 2c 2d").category).toBe("twoPair");
  });

  it("takes the best straight flush over a plain flush", () => {
    expect(score("9h 8h 7h 6h 5h Ah 2c").category).toBe("straightFlush");
  });

  it("accepts five, six or seven cards and rejects anything else", () => {
    expect(() => evaluate(cards("Ah Kh Qh Jh"))).toThrow();
    expect(() => evaluate(cards("Ah Kh Qh Jh Th 9h 8h 7h"))).toThrow();
    expect(() => evaluate(cards("Ah Ah Qh Jh Th"))).toThrow();
    expect(score("Ah Kh Qh Jh Th 2c").category).toBe("straightFlush");
  });
});

describe("compareHands", () => {
  it("ties when the board plays", () => {
    const board = "As Ks Qs Js Ts";
    expect(compareHands(cards(`${board} 2c 3d`), cards(`${board} 4c 5d`))).toBe(
      0,
    );
  });

  it("ties on equal hands of different suits", () => {
    expect(
      compareHands(
        cards("Ah Kd Qs Jc 9h 2c 3d"),
        cards("Ad Kc Qh Js 9d 2h 3s"),
      ),
    ).toBe(0);
  });
});

describe("settleShowdown", () => {
  const board = cards("2c 7d 9h Js 3c");

  it("gives the whole pot to the better hand", () => {
    const result = settleShowdown({
      hero: ["Ah", "Ad"],
      villain: ["Kh", "Kd"],
      board,
      pot: 20,
      stacks: { hero: 40, villain: 30 },
    });
    expect(result.winner).toBe("hero");
    expect(result.payout).toEqual({ hero: 20, villain: 0 });
    expect(result.stacks).toEqual({ hero: 60, villain: 30 });
    expect(result.heroCategory).toBe("pair");
  });

  it("gives the pot to the villain when the villain is ahead", () => {
    const result = settleShowdown({
      hero: ["Ah", "Qd"],
      villain: ["Jh", "Jd"],
      board,
      pot: 12,
      stacks: { hero: 0, villain: 5 },
    });
    expect(result.winner).toBe("villain");
    expect(result.stacks).toEqual({ hero: 0, villain: 17 });
  });

  it("splits the pot on a tie", () => {
    const result = settleShowdown({
      hero: ["Ah", "Kd"],
      villain: ["As", "Kc"],
      board: cards("Qc Jd Th 2s 3c"),
      pot: 15,
      stacks: { hero: 10, villain: 10 },
    });
    expect(result.winner).toBe("tie");
    expect(result.payout).toEqual({ hero: 7.5, villain: 7.5 });
    expect(result.stacks).toEqual({ hero: 17.5, villain: 17.5 });
  });

  it("conserves the chips", () => {
    const result = settleShowdown({
      hero: ["Ah", "Qd"],
      villain: ["Jh", "Jd"],
      board,
      pot: 33.3,
      stacks: { hero: 1.1, villain: 2.2 },
    });
    expect(result.stacks.hero + result.stacks.villain).toBeCloseTo(36.6, 9);
  });

  it("needs a full board", () => {
    expect(() =>
      settleShowdown({
        hero: ["Ah", "Ad"],
        villain: ["Kh", "Kd"],
        board: board.slice(0, 4),
        pot: 1,
        stacks: { hero: 1, villain: 1 },
      }),
    ).toThrow();
  });

  it("rejects a card dealt twice", () => {
    expect(() =>
      settleShowdown({
        hero: ["Ah", "Ad"],
        villain: ["Ah", "Kd"],
        board,
        pot: 1,
        stacks: { hero: 1, villain: 1 },
      }),
    ).toThrow();
  });
});
