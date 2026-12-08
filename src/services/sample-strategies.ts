// Illustrative ranges written by hand to try the viewer. They were not computed by any solver
// and are not playing advice.

import { createManualProvider } from "./strategy-provider";
import { HAND_CLASSES } from "../core/ranges/hands";

const list = (hands: string) => hands.split(" ");

/** Every hand gets `rest`, then each group overrides it. */
function build(rest: Record<string, number>, groups: [string, Record<string, number>][]) {
  const hands = Object.fromEntries(HAND_CLASSES.map((hand) => [hand, rest]));
  for (const [names, frequencies] of groups) {
    for (const hand of list(names)) hands[hand] = frequencies;
  }
  return hands;
}

const opening = {
  actions: [
    { id: "fold", kind: "fold" },
    { id: "raise", kind: "raise", sizeBb: 2.5 },
  ],
  hands: build({ fold: 1 }, [
    [
      "AA KK QQ JJ TT 99 88 77 66 55 AKs AQs AJs ATs A9s A8s A7s A6s A5s A4s A3s A2s KQs KJs " +
        "KTs K9s QJs QTs Q9s JTs J9s T9s 98s 87s 76s AKo AQo AJo ATo KQo KJo QJo",
      { raise: 1 },
    ],
    ["44 33 22 K8s Q8s J8s T8s 97s 86s 65s 54s KTo QTo JTo A9o", { raise: 0.5, fold: 0.5 }],
  ]),
};

const defence = (() => {
  const hands = build({ fold: 1 }, [
    ["AA KK QQ AKs AKo", { raise: 1 }],
    ["JJ TT AQs A5s A4s KQs", { raise: 0.4, call: 0.6 }],
    [
      "99 88 77 66 55 44 33 22 AJs ATs A9s A8s A7s A6s A3s A2s KJs KTs K9s QJs QTs Q9s JTs " +
        "J9s T9s T8s 98s 97s 87s 76s 65s 54s AQo AJo KQo",
      { call: 1 },
    ],
    ["ATo KJo QJo K8s Q8s J8s 86s 75s", { call: 0.5, fold: 0.5 }],
  ]);
  // A few hands left without data, and one suit played differently from its class.
  delete hands["72o"];
  delete hands["82o"];
  delete hands["32o"];
  hands["AsQs"] = { raise: 1 };
  return {
    actions: [
      { id: "fold", kind: "fold" },
      { id: "call", kind: "call" },
      { id: "raise", kind: "raise", sizeBb: 11 },
    ],
    hands,
  };
})();

export const sampleProvider = createManualProvider([
  {
    id: "sample-open",
    name: "Sample: opening range",
    position: "BTN",
    stackBb: 100,
    data: opening,
    isSample: true,
  },
  {
    id: "sample-defence",
    name: "Sample: facing a raise",
    position: "BB",
    stackBb: 100,
    data: defence,
    isSample: true,
  },
]);
