import { DECK } from "../../core/training/cards";
import type { StartNode } from "../../core/training/betting";
import type { HandConfig } from "../../core/training/hand";
import { shuffled, type RngMode } from "../../core/training/rng";
import { sampleTree } from "../../services/sample-tree";

export const SPOT_TITLE = "Sample spot: BTN vs. CO, 3-bet pot, 30 bb";

const provider = sampleTree();

/** Hero on the button, villain in the cutoff acting first on every street. */
export function practiceConfig(seed: number, handNumber: number, rng: RngMode = "off"): HandConfig {
  const start: StartNode = {
    street: "flop",
    board: shuffled(DECK, seed, handNumber * 1000 + 7).slice(0, 3),
    pot: 6.5,
    stacks: { hero: 27, villain: 27 },
    toAct: "villain",
    oop: "villain",
  };
  return { seed, handNumber, start, provider, rng };
}
