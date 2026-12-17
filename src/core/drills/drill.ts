// A drill is a saved training configuration with a name, description and tags (M05). Only what the
// trainer can actually vary today is part of the configuration: the spot, the opponent randomness
// and the seed.

import type { RngMode } from "../training/rng";

export const SPOTS = [{ id: "sample-btn-co-3bet", label: "Sample: BTN vs. CO, 3-bet pot, 30 bb" }];

export interface DrillConfiguration {
  version: 1;
  spot: string;
  rng: RngMode;
  /** A fixed seed replays the same cards; null draws a new one for each session. */
  seed: number | null;
}

/** A closed palette: every color has a name, and the tag text is always shown with it. */
export const TAG_COLORS = ["gray", "red", "orange", "yellow", "green", "blue", "purple"] as const;
export type TagColor = (typeof TAG_COLORS)[number];

export interface Tag {
  name: string;
  color: TagColor;
}

/** What the user edits; the id identifies it in storage. */
export interface DrillDraft {
  id: string;
  name: string;
  description: string;
  configuration: DrillConfiguration;
  tags: Tag[];
}

export interface Drill extends DrillDraft {
  handsPlayed: number;
  /** Mean reference score of the recorded decisions, 0 to 1; null before any scored one. */
  averageScore: number | null;
}

export const DEFAULT_CONFIGURATION: DrillConfiguration = {
  version: 1,
  spot: SPOTS[0]!.id,
  rng: "off",
  seed: null,
};

export const newDrillId = () =>
  `drill-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6)}`;

const MODES: readonly unknown[] = ["off", "high", "low"];

export function parseConfiguration(value: unknown): DrillConfiguration | null {
  const v = value as Record<string, unknown> | null;
  if (typeof v !== "object" || v === null) return null;
  if (v.version !== 1 || !MODES.includes(v.rng)) return null;
  if (!SPOTS.some((spot) => spot.id === v.spot)) return null;
  if (!(v.seed === null || Number.isSafeInteger(v.seed))) return null;
  return {
    version: 1,
    spot: v.spot as string,
    rng: v.rng as RngMode,
    seed: v.seed as number | null,
  };
}

/** Trimmed, unique by name ignoring case; the last color given for a name wins. */
export function normalizeTags(tags: readonly Tag[]): Tag[] {
  const byName = new Map<string, Tag>();
  for (const { name, color } of tags) {
    const trimmed = name.trim();
    if (trimmed !== "") byName.set(trimmed.toLowerCase(), { name: trimmed, color });
  }
  return [...byName.values()];
}

export function allTags(drills: readonly Drill[]): Tag[] {
  return normalizeTags(drills.flatMap((drill) => drill.tags)).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
}

export interface DrillFilter {
  search: string;
  tags: readonly string[];
  match: "all" | "any";
}

/** ALL keeps drills holding every chosen tag, ANY those holding at least one. */
export function filterDrills(drills: readonly Drill[], filter: DrillFilter): Drill[] {
  const search = filter.search.trim().toLowerCase();
  const wanted = filter.tags.map((tag) => tag.toLowerCase());
  return drills.filter((drill) => {
    const text = `${drill.name} ${drill.description}`.toLowerCase();
    if (!text.includes(search)) return false;
    if (wanted.length === 0) return true;
    const held = new Set(drill.tags.map((tag) => tag.name.toLowerCase()));
    return filter.match === "all"
      ? wanted.every((tag) => held.has(tag))
      : wanted.some((tag) => held.has(tag));
  });
}

export type DrillSort = "manual" | "name" | "hands" | "score";

/** `manual` is the stored order. Drills without a score sort last. */
export function sortDrills(drills: readonly Drill[], sort: DrillSort): Drill[] {
  const sorted = [...drills];
  if (sort === "name") sorted.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "hands") sorted.sort((a, b) => b.handsPlayed - a.handsPlayed);
  if (sort === "score") sorted.sort((a, b) => (b.averageScore ?? -1) - (a.averageScore ?? -1));
  return sorted;
}

/** An independent copy: nothing is shared with the source. */
export function duplicateDrill(drill: DrillDraft, id: string): DrillDraft {
  return {
    id,
    name: `${drill.name} (copy)`,
    description: drill.description,
    configuration: { ...drill.configuration },
    tags: drill.tags.map((tag) => ({ ...tag })),
  };
}
