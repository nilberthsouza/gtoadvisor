// Versioned export format of drills. Imported text is outside data: everything is validated, and a
// file with one bad drill is refused as a whole.

import {
  normalizeTags,
  parseConfiguration,
  TAG_COLORS,
  type DrillDraft,
  type Tag,
  type TagColor,
} from "./drill";

const FORMAT = "gtoadvisor.drills";
const VERSION = 1;
const MAX_DRILLS = 500;

export function exportDrills(drills: readonly DrillDraft[]): string {
  return JSON.stringify(
    {
      format: FORMAT,
      version: VERSION,
      drills: drills.map(({ name, description, configuration, tags }) => ({
        name,
        description,
        configuration,
        tags,
      })),
    },
    null,
    2,
  );
}

export type ImportResult = { ok: true; drills: DrillDraft[] } | { ok: false; error: string };

const fail = (error: string): ImportResult => ({ ok: false, error });

function parseTag(value: unknown): Tag | null {
  const v = value as Record<string, unknown> | null;
  if (typeof v?.name !== "string" || !TAG_COLORS.includes(v.color as TagColor)) return null;
  return { name: v.name, color: v.color as TagColor };
}

/** Imported drills get new ids, so an import never overwrites an existing drill. */
export function importDrills(text: string, newId: () => string): ImportResult {
  let data: Record<string, unknown> | null;
  try {
    data = JSON.parse(text) as Record<string, unknown> | null;
  } catch {
    return fail("This is not JSON.");
  }
  if (data?.format !== FORMAT) return fail("This is not a GTOAdvisor drill export.");
  if (data.version !== VERSION) return fail(`Unsupported export version: ${String(data.version)}.`);
  const list = data.drills;
  if (!Array.isArray(list) || list.length === 0) return fail("The export has no drills.");
  if (list.length > MAX_DRILLS) return fail(`At most ${MAX_DRILLS} drills per import.`);

  const drills: DrillDraft[] = [];
  for (const [index, item] of list.entries()) {
    const v = item as Record<string, unknown> | null;
    const configuration = parseConfiguration(v?.configuration);
    const tags = Array.isArray(v?.tags) ? v.tags.map(parseTag) : [null];
    const name = typeof v?.name === "string" ? v.name.trim() : "";
    const description = v?.description;
    if (!name || typeof description !== "string" || !configuration || tags.includes(null)) {
      return fail(`Drill ${index + 1} is invalid; nothing was imported.`);
    }
    drills.push({
      id: newId(),
      name,
      description,
      configuration,
      tags: normalizeTags(tags as Tag[]),
    });
  }
  return { ok: true, drills };
}
