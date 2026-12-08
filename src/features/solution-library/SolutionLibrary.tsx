import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { Stack } from "../../components/Stack";
import { Table, type Column } from "../../components/Table";
import { describeProvenance } from "../../core/solutions/provenance";
import {
  EMPTY_QUERY,
  type SolutionClient,
  type SolutionQuery,
  type SolutionSummary,
} from "../../database/solutions";
import { useShortcuts } from "../../shortcuts/react";
import { bb, playersLabel, rake, show, times, yesNo } from "./format";
import { SolutionDetails } from "./SolutionDetails";
import { SolutionFilters } from "./SolutionFilters";

export function SolutionLibrary({ client }: { client: SolutionClient }) {
  const [query, setQuery] = useState<SolutionQuery>(EMPTY_QUERY);
  const [library, setLibrary] = useState<SolutionSummary[] | null>(null);
  const [results, setResults] = useState<SolutionSummary[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Bumped after a change to the data, to read it again. */
  const [version, setVersion] = useState(0);
  const search = useRef<HTMLInputElement>(null);
  const count = useRef<HTMLParagraphElement>(null);

  useShortcuts({ search: () => search.current?.focus() });

  // The whole library: which filter values exist and whether there are samples.
  useEffect(() => {
    let active = true;
    client.list(EMPTY_QUERY).then(
      (found) => active && setLibrary(found),
      (reason: unknown) => active && setError(String(reason)),
    );
    return () => {
      active = false;
    };
  }, [client, version]);

  useEffect(() => {
    let active = true;
    client.list(query).then(
      (found) => active && setResults(found),
      (reason: unknown) => active && setError(String(reason)),
    );
    return () => {
      active = false;
    };
  }, [client, query, version]);

  const change = async (operation: () => Promise<unknown>) => {
    try {
      await operation();
      setError(null);
      setVersion((v) => v + 1);
    } catch (reason) {
      setError(String(reason));
    }
  };

  const toggleFavorite = (solution: SolutionSummary) => {
    // The row is about to disappear; keep keyboard focus in the results.
    if (query.favoritesOnly) count.current?.focus();
    void change(() => client.setFavorite(solution.id, !solution.isFavorite));
  };

  if (error && (library === null || results === null)) {
    return (
      <p role="alert" className="alert">
        {error}
      </p>
    );
  }
  if (library === null || results === null) return <p>Loading solutions…</p>;

  const columns: Column<SolutionSummary>[] = [
    {
      header: "Solution",
      cell: (solution) => {
        const provenance = describeProvenance(solution);
        return (
          <>
            <button
              type="button"
              className="link-button"
              aria-current={solution.id === selectedId ? "true" : undefined}
              onClick={() => setSelectedId(solution.id)}
            >
              {solution.name}
            </button>
            <span className="provenance">
              {[provenance.origin, provenance.classification, ...provenance.notices].join(" · ")}
            </span>
          </>
        );
      },
    },
    {
      header: "Favorite",
      cell: (solution) => (
        <button
          type="button"
          className="star"
          aria-label={`Favorite: ${solution.name}`}
          aria-pressed={solution.isFavorite}
          onClick={() => toggleFavorite(solution)}
        >
          {solution.isFavorite ? "★" : "☆"}
        </button>
      ),
    },
    { header: "Stack", cell: (s) => show(s.stackBb, bb), numeric: true },
    { header: "Players", cell: (s) => show(s.tableSize, playersLabel) },
    { header: "Rake", cell: rake },
    { header: "Open", cell: (s) => show(s.openSizeBb, times), numeric: true },
    { header: "3-bet", cell: (s) => show(s.preflopSizes?.[0] ?? null, bb), numeric: true },
    { header: "Cash drop", cell: (s) => show(s.cashDrop, yesNo) },
  ];

  const selected = library.find((solution) => solution.id === selectedId);
  const hasSamples = library.some((solution) => solution.isSample);

  return (
    <Stack>
      {error && (
        <p role="alert" className="alert">
          {error}
        </p>
      )}
      {library.length === 0 ? (
        <Stack>
          <p>
            The library is empty. Sample entries describe example spots, without strategies, so you
            can try the filters.
          </p>
          <div>
            <Button variant="primary" onClick={() => void change(client.loadSamples)}>
              Load sample data
            </Button>
          </div>
        </Stack>
      ) : (
        <div className="library">
          <SolutionFilters
            library={library}
            query={query}
            onChange={setQuery}
            searchRef={search}
          />
          <Stack>
            <Stack row>
              <p ref={count} role="status" tabIndex={-1} className="muted">
                {results.length === 1 ? "1 solution" : `${results.length} solutions`}
              </p>
              {hasSamples && (
                <Button onClick={() => setConfirming(true)}>Remove sample data</Button>
              )}
            </Stack>
            {results.length === 0 ? (
              <p>No solutions match these filters.</p>
            ) : (
              <div className="table-scroll">
                <Table
                  caption="Solutions"
                  columns={columns}
                  rows={results}
                  rowKey={(s) => s.id}
                  rowClassName={(s) => (s.id === selectedId ? "selected" : undefined)}
                />
              </div>
            )}
            {selected && <SolutionDetails solution={selected} />}
          </Stack>
        </div>
      )}
      <Dialog open={confirming} title="Remove sample data?" onClose={() => setConfirming(false)}>
        <p>Every sample entry is removed. Your own solutions are kept.</p>
        <Button
          variant="primary"
          onClick={() => {
            setConfirming(false);
            void change(client.removeSamples);
          }}
        >
          Remove
        </Button>
      </Dialog>
    </Stack>
  );
}
