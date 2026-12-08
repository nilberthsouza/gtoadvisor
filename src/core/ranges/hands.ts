// Starting hands of Texas hold'em. Names are canonical: higher rank first ("AKs", never "KAs"),
// and combos list suits in the order s, h, d, c when the ranks are equal ("AsAh").

export const RANKS = ["A", "K", "Q", "J", "T", "9", "8", "7", "6", "5", "4", "3", "2"] as const;
export const SUITS = ["s", "h", "d", "c"] as const;
export const TOTAL_COMBOS = 1326;

export type HandKind = "pair" | "suited" | "offsuit";
/** One of the 169 classes, such as "AA", "AKs" or "AKo". */
export type HandClass = string;
/** One of the 1326 two-card combinations, such as "AsKh". */
export type Combo = string;

/** 13x13: pairs on the diagonal, suited above it, offsuit below. */
export const MATRIX: readonly (readonly HandClass[])[] = RANKS.map((rowRank, row) =>
  RANKS.map((columnRank, column) => {
    if (row === column) return `${rowRank}${rowRank}`;
    return column > row ? `${rowRank}${columnRank}s` : `${columnRank}${rowRank}o`;
  }),
);

/** Row by row, as in the matrix. */
export const HAND_CLASSES: readonly HandClass[] = MATRIX.flat();

export function handKind(hand: HandClass): HandKind {
  if (hand.length === 2) return "pair";
  return hand.endsWith("s") ? "suited" : "offsuit";
}

function buildCombos(hand: HandClass): Combo[] {
  const [high, low] = [hand[0]!, hand[1]!];
  const kind = handKind(hand);
  return SUITS.flatMap((first, i) =>
    SUITS.filter((second, j) => {
      if (kind === "pair") return j > i;
      return (first === second) === (kind === "suited");
    }).map((second) => `${high}${first}${low}${second}`),
  );
}

const COMBOS = new Map(HAND_CLASSES.map((hand) => [hand, buildCombos(hand)]));
const CLASS_OF = new Map(
  [...COMBOS].flatMap(([hand, combos]) => combos.map((combo) => [combo, hand] as const)),
);

export const isHandClass = (name: string) => COMBOS.has(name);
export const isCombo = (name: string) => CLASS_OF.has(name);

export function combosOf(hand: HandClass): readonly Combo[] {
  const combos = COMBOS.get(hand);
  if (!combos) throw new Error(`Unknown hand ${hand}`);
  return combos;
}

export function handClassOf(combo: Combo): HandClass {
  const hand = CLASS_OF.get(combo);
  if (!hand) throw new Error(`Unknown combo ${combo}`);
  return hand;
}
