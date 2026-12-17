// A first set of postflop solves, offered once the engine is found. The plan is editable and only
// runs when asked. Sizes are measured with a dry run first, so a spot that does not fit the memory
// budget is skipped instead of attempted. Each result is a saved run like any other.

import type { SolverRunClient } from "../database/solver-runs";
import { EngineRunError, type EngineClient } from "./client";
import {
  buildRequest,
  DEFAULT_FORM,
  formFromPreset,
  POT_TYPE_NAMES,
  POT_TYPES,
  SIZINGS,
  type PotType,
  type Ranges,
  type Sizing,
  type SolveForm,
} from "./solve-request";

export interface PackSpot {
  board: string;
  potType: PotType;
  sizing: Sizing;
}

export interface PackPlan {
  spots: PackSpot[];
  depth: string;
  oopId: string;
  ipId: string;
  iterations: string;
  target: string;
  memoryMb: string;
}

// Measured on the owner's 6 GB machine with the sample ranges: the flops need 0.5 to 0.9 GB with
// compact storage and solve in about one to two minutes each; turn and river take seconds.
export const DEFAULT_PLAN: PackPlan = {
  spots: [
    { board: "As 7d 2c", potType: "srp", sizing: "small" },
    { board: "Kh 9s 4d", potType: "srp", sizing: "small" },
    { board: "Ts 9s 8d", potType: "srp", sizing: "small" },
    { board: "Kh Qh 5s", potType: "3bet", sizing: "small" },
    { board: "As 7d 2c 9h", potType: "srp", sizing: "standard" },
    { board: "As 7d 2c 9h 3s", potType: "srp", sizing: "standard" },
  ],
  depth: "100",
  oopId: "sample-defence",
  ipId: "sample-open",
  iterations: "200",
  target: "1",
  memoryMb: "1500",
};

const KEY = "gtoadvisor.starterPack";

export function loadPlan(): PackPlan {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "") as PackPlan;
    const text = [stored.depth, stored.oopId, stored.ipId, stored.iterations, stored.target, stored.memoryMb];
    const valid =
      text.every((v) => typeof v === "string") &&
      Array.isArray(stored.spots) &&
      stored.spots.every(
        (s) =>
          typeof s.board === "string" &&
          POT_TYPES.includes(s.potType) &&
          SIZINGS.includes(s.sizing),
      );
    return valid ? stored : DEFAULT_PLAN;
  } catch {
    return DEFAULT_PLAN;
  }
}

export const savePlan = (plan: PackPlan) => localStorage.setItem(KEY, JSON.stringify(plan));

export const spotName = (spot: PackSpot) =>
  `${spot.board.trim()} · ${POT_TYPE_NAMES[spot.potType]}`;

/** Throws, with the reason in words, when the spot cannot be sent. */
export function packRequest(
  plan: PackPlan,
  spot: PackSpot,
  ranges: Ranges,
  { dryRun = false }: { dryRun?: boolean } = {},
): Record<string, unknown> {
  const form: SolveForm = {
    ...DEFAULT_FORM,
    ...formFromPreset(spot.sizing, spot.potType, Number(plan.depth)),
    board: spot.board,
    maxAggressions: "2",
    iterations: plan.iterations,
    target: plan.target,
    memoryMb: plan.memoryMb,
  };
  const request = buildRequest(form, ranges, { dryRun });
  // Half the memory of the default storage, which is what lets flops fit a small machine.
  (request.configuration as Record<string, unknown>).precision = "compact";
  return request;
}

/** The same request whatever order its keys come back in. */
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_, v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  );

export type PackState = "pending" | "running" | "done" | "saved" | "too-big" | "failed";

export interface PackItem {
  name: string;
  state: PackState;
  detail?: string;
}

export async function runStarterPack({
  plan,
  ranges,
  engine,
  runs,
  onUpdate,
  shouldStop = () => false,
}: {
  plan: PackPlan;
  ranges: Ranges;
  engine: EngineClient;
  runs: SolverRunClient;
  onUpdate: (items: PackItem[]) => void;
  shouldStop?: () => boolean;
}): Promise<void> {
  const items: PackItem[] = plan.spots.map((spot) => ({ name: spotName(spot), state: "pending" }));
  const set = (i: number, patch: Partial<PackItem>) => {
    items[i] = { ...items[i]!, ...patch };
    onUpdate([...items]);
  };
  onUpdate([...items]);
  const saved = new Set(
    (await runs.list().catch(() => [])).map((run) => canonical(run.request)),
  );
  for (const [i, spot] of plan.spots.entries()) {
    if (shouldStop()) return;
    try {
      const request = packRequest(plan, spot, ranges);
      if (saved.has(canonical(request))) {
        set(i, { state: "saved" });
        continue;
      }
      set(i, { state: "running" });
      const estimate = await engine.estimate(packRequest(plan, spot, ranges, { dryRun: true }));
      const mb = Number(estimate.memory_bytes_compact ?? estimate.memory_bytes) / 1e6;
      if (mb > Number(plan.memoryMb)) {
        set(i, { state: "too-big", detail: `needs ${Math.ceil(mb)} MB` });
        continue;
      }
      const result = (await engine.solve(request)).results[0]!;
      await runs.save(request, result, spotName(spot));
      set(i, { state: "done" });
    } catch (error) {
      const tooBig = error instanceof EngineRunError && error.code === "INSUFFICIENT_MEMORY";
      set(i, {
        state: tooBig ? "too-big" : "failed",
        detail: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
