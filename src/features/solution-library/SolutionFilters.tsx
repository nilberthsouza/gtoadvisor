import type { Ref } from "react";
import { Button } from "../../components/Button";
import { ChoiceGroup, type Choice } from "../../components/ChoiceGroup";
import { Select } from "../../components/Select";
import { Stack } from "../../components/Stack";
import { TextField } from "../../components/TextField";
import { ORIGIN_LABELS } from "../../core/solutions/provenance";
import { EMPTY_QUERY, type SolutionQuery, type SolutionSummary } from "../../database/solutions";
import { bb, GAME_LABELS, percent, playersLabel, statusLabel, times } from "./format";

const SORTS: Record<string, { label: string; sort: SolutionQuery["sort"] }> = {
  "name-asc": { label: "Name", sort: { field: "name", descending: false } },
  "stack-desc": { label: "Stack, deepest first", sort: { field: "stackBb", descending: true } },
  "stack-asc": { label: "Stack, shortest first", sort: { field: "stackBb", descending: false } },
  "players-desc": { label: "Players, most first", sort: { field: "tableSize", descending: true } },
  "created-desc": { label: "Newest", sort: { field: "createdAt", descending: true } },
};

/** "Any" followed by the distinct values present in the library. */
function present<T extends string | number>(
  values: (T | null)[],
  label: (value: T) => string,
  descending = false,
): Choice<T | null>[] {
  const distinct = [...new Set(values.filter((v): v is T => v !== null))].sort((a, b) =>
    typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b)),
  );
  if (descending) distinct.reverse();
  return [{ value: null, label: "Any" }, ...distinct.map((v) => ({ value: v, label: label(v) }))];
}

type ListField = {
  [K in keyof SolutionQuery]: SolutionQuery[K] extends unknown[] ? K : never;
}[keyof SolutionQuery];

interface Props {
  library: SolutionSummary[];
  query: SolutionQuery;
  onChange: (query: SolutionQuery) => void;
  searchRef: Ref<HTMLInputElement>;
}

export function SolutionFilters({ library, query, onChange, searchRef }: Props) {
  const set = (change: Partial<SolutionQuery>) => onChange({ ...query, ...change });

  const single = <K extends ListField>(
    legend: string,
    field: K,
    options: Choice<SolutionQuery[K][number] | null>[],
  ) => (
    <ChoiceGroup
      legend={legend}
      options={options}
      value={(query[field][0] ?? null) as SolutionQuery[K][number] | null}
      onChange={(value) => set({ [field]: value === null ? [] : [value] })}
    />
  );

  const flag = (legend: string, field: "coldCall" | "cashDrop", yes: string, no: string) => (
    <ChoiceGroup<boolean | null>
      legend={legend}
      options={[
        { value: null, label: "Any" },
        { value: true, label: yes },
        { value: false, label: no },
      ]}
      value={query[field]}
      onChange={(value) => set({ [field]: value })}
    />
  );

  const sortKey = Object.keys(SORTS).find(
    (key) =>
      SORTS[key]!.sort.field === query.sort.field &&
      SORTS[key]!.sort.descending === query.sort.descending,
  );

  return (
    <search className="filters" aria-label="Filter solutions">
      <Stack>
        <TextField
          ref={searchRef}
          type="search"
          label="Search"
          value={query.search}
          onChange={(event) => set({ search: event.target.value })}
        />
        <Select
          label="Sort by"
          options={Object.entries(SORTS).map(([value, { label }]) => ({ value, label }))}
          value={sortKey}
          onChange={(event) => set({ sort: SORTS[event.target.value]!.sort })}
        />
        <label className="checkbox">
          <input
            type="checkbox"
            checked={query.favoritesOnly}
            onChange={(event) => set({ favoritesOnly: event.target.checked })}
          />
          Favorites only
        </label>
        {single("Game", "gameTypes", present(library.map((s) => s.gameType), (v) => GAME_LABELS[v]))}
        {single("Players", "tableSizes", present(library.map((s) => s.tableSize), playersLabel))}
        {single("Stack", "stackBb", present(library.map((s) => s.stackBb), bb, true))}
        {single("Rake", "rakePercent", present(library.map((s) => s.rakePercent), percent))}
        {single("Opening size", "openSizeBb", present(library.map((s) => s.openSizeBb), times))}
        {single(
          "Preflop raise sizes",
          "preflopSizes",
          present(library.flatMap((s) => s.preflopSizes ?? []), bb),
        )}
        {single(
          "Postflop bet sizes",
          "postflopSizes",
          present(library.flatMap((s) => s.postflopSizes ?? []), percent),
        )}
        {flag("Cold calls", "coldCall", "With", "Without")}
        {flag("Cash drop", "cashDrop", "With", "None")}
        {single("Status", "statuses", present(library.map((s) => s.status), statusLabel))}
        {single("Origin", "origins", present(library.map((s) => s.origin), (v) => ORIGIN_LABELS[v]))}
        <Button onClick={() => onChange({ ...EMPTY_QUERY, sort: query.sort })}>
          Clear filters
        </Button>
      </Stack>
    </search>
  );
}
