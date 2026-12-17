import { useCallback, useEffect, useState } from "react";
import { Button } from "../../components/Button";
import { ChoiceGroup } from "../../components/ChoiceGroup";
import { Dialog } from "../../components/Dialog";
import { Select } from "../../components/Select";
import { Stack } from "../../components/Stack";
import { TextArea } from "../../components/TextArea";
import { TextField } from "../../components/TextField";
import {
  allTags,
  DEFAULT_CONFIGURATION,
  duplicateDrill,
  filterDrills,
  newDrillId,
  sortDrills,
  SPOTS,
  type Drill,
  type DrillDraft,
  type DrillSort,
} from "../../core/drills/drill";
import { exportDrills, importDrills } from "../../core/drills/exchange";
import type { DrillClient } from "../../database/drills";
import { DrillEditor } from "./DrillEditor";
import { TagChip } from "./TagChip";

interface Props {
  client: DrillClient;
  onPlay: (drill: DrillDraft) => void;
}

const SORTS: { value: DrillSort; label: string }[] = [
  { value: "manual", label: "My order" },
  { value: "name", label: "Name" },
  { value: "hands", label: "Hands played" },
  { value: "score", label: "Average reference score" },
];

const MATCHES = [
  { value: "all" as const, label: "All tags" },
  { value: "any" as const, label: "Any tag" },
];

const blank = (): DrillDraft => ({
  id: newDrillId(),
  name: "",
  description: "",
  configuration: DEFAULT_CONFIGURATION,
  tags: [],
});

function facts(drill: Drill): string {
  const { spot, rng, seed } = drill.configuration;
  return [
    SPOTS.find((s) => s.id === spot)?.label,
    `Randomness ${rng}`,
    seed === null ? null : `Seed ${seed}`,
    `Hands played: ${drill.handsPlayed}`,
    drill.averageScore === null
      ? null
      : `Average reference score: ${Math.round(drill.averageScore * 100)}%`,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function DrillsView({ client, onPlay }: Props) {
  const [drills, setDrills] = useState<Drill[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [match, setMatch] = useState<"all" | "any">("all");
  const [sort, setSort] = useState<DrillSort>("manual");
  const [editing, setEditing] = useState<DrillDraft | null>(null);
  const [deleting, setDeleting] = useState<Drill | null>(null);
  const [exported, setExported] = useState<string | null>(null);
  const [importText, setImportText] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const reload = useCallback(
    () =>
      client.list().then(
        (list) => {
          setDrills(list);
          setError(null);
        },
        (reason) => setError(String(reason)),
      ),
    [client],
  );
  useEffect(() => {
    void reload();
  }, [reload]);

  const change = (operation: Promise<void>, done: string) =>
    operation.then(
      () => {
        setMessage(done);
        return reload();
      },
      (reason) => setError(String(reason)),
    );

  if (drills === null) {
    return error ? <p role="alert">{error}</p> : <p role="status">Loading drills…</p>;
  }

  if (editing) {
    return (
      <DrillEditor
        title={drills.some(({ id }) => id === editing.id) ? "Edit drill" : "New drill"}
        drill={editing}
        onSave={(drill) => {
          setEditing(null);
          void change(client.save([drill]), `Saved ${drill.name}`);
        }}
        onCancel={() => setEditing(null)}
      />
    );
  }

  const tags = allTags(drills);
  // A tag that no drill holds any more stops filtering.
  const active = chosen.filter((name) => tags.some((tag) => tag.name === name));
  const shown = sortDrills(filterDrills(drills, { search, tags: active, match }), sort);
  const canReorder = sort === "manual" && search.trim() === "" && active.length === 0;

  const move = (index: number, by: number) => {
    const ids = drills.map(({ id }) => id);
    const [moved] = ids.splice(index, 1);
    ids.splice(index + by, 0, moved!);
    void change(client.reorder(ids), `Moved ${drills[index]!.name}`);
  };

  const runImport = () => {
    const result = importDrills(importText ?? "", newDrillId);
    if (!result.ok) return setImportError(result.error);
    setImportText(null);
    void change(client.save(result.drills), `Imported ${result.drills.length} drill(s)`);
  };

  return (
    <Stack>
      <div className="toolbar">
        <Button variant="primary" onClick={() => setEditing(blank())}>
          New drill
        </Button>
        <Button
          onClick={() => {
            setImportError(null);
            setImportText("");
          }}
        >
          Import
        </Button>
        <Button disabled={shown.length === 0} onClick={() => setExported(exportDrills(shown))}>
          Export shown
        </Button>
      </div>
      <div className="toolbar">
        <TextField label="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select
          label="Sort by"
          options={SORTS}
          value={sort}
          onChange={(e) => setSort(e.target.value as DrillSort)}
        />
      </div>
      {tags.length > 0 && (
        <div className="toolbar">
          <fieldset className="choices">
            <legend>Filter by tags</legend>
            {tags.map((tag) => (
              <label key={tag.name} className="checkbox">
                <input
                  type="checkbox"
                  checked={active.includes(tag.name)}
                  onChange={(e) =>
                    setChosen(
                      e.target.checked
                        ? [...active, tag.name]
                        : active.filter((name) => name !== tag.name),
                    )
                  }
                />
                <TagChip tag={tag} />
              </label>
            ))}
          </fieldset>
          <ChoiceGroup legend="Match" options={MATCHES} value={match} onChange={setMatch} />
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <p role="status">{message}</p>
      {shown.length === 0 ? (
        <p className="muted">
          {drills.length === 0 ? "No drills yet." : "No drill matches the filters."}
        </p>
      ) : (
        <ul className="drills" aria-label="Saved drills">
          {shown.map((drill, index) => (
            <li key={drill.id} className="panel" aria-label={drill.name}>
              <h3>{drill.name}</h3>
              {drill.description && <p>{drill.description}</p>}
              <p className="muted">{facts(drill)}</p>
              <p>
                {drill.tags.map((tag) => (
                  <TagChip key={tag.name} tag={tag} />
                ))}
              </p>
              <div className="toolbar">
                <Button variant="primary" onClick={() => onPlay(drill)}>
                  Play
                </Button>
                <Button onClick={() => setEditing(drill)}>Edit</Button>
                <Button
                  onClick={() =>
                    void change(
                      client.save([duplicateDrill(drill, newDrillId())]),
                      `Duplicated ${drill.name}`,
                    )
                  }
                >
                  Duplicate
                </Button>
                <Button onClick={() => setExported(exportDrills([drill]))}>Export</Button>
                <Button onClick={() => setDeleting(drill)}>Delete</Button>
                {canReorder && (
                  <>
                    <Button disabled={index === 0} onClick={() => move(index, -1)}>
                      Move up
                    </Button>
                    <Button disabled={index === shown.length - 1} onClick={() => move(index, 1)}>
                      Move down
                    </Button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={deleting !== null} title="Delete drill" onClose={() => setDeleting(null)}>
        <p>Delete {deleting?.name}? Its played sessions and their history are kept.</p>
        <Button
          variant="primary"
          onClick={() => {
            const { id, name } = deleting!;
            setDeleting(null);
            void change(client.remove(id), `Deleted ${name}`);
          }}
        >
          Delete drill
        </Button>
      </Dialog>
      <Dialog open={exported !== null} title="Export drills" onClose={() => setExported(null)}>
        <TextArea label="Drill export (JSON)" readOnly value={exported ?? ""} />
        <Button onClick={() => void navigator.clipboard?.writeText(exported ?? "")}>Copy</Button>
        <a
          className="button button-secondary"
          download="gtoadvisor-drills.json"
          href={`data:application/json;charset=utf-8,${encodeURIComponent(exported ?? "")}`}
        >
          Download file
        </a>
      </Dialog>
      <Dialog open={importText !== null} title="Import drills" onClose={() => setImportText(null)}>
        <TextArea
          label="Paste a drill export"
          value={importText ?? ""}
          onChange={(e) => {
            setImportText(e.target.value);
            setImportError(null);
          }}
        />
        <TextField
          label="Or choose a file"
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            void e.target.files?.[0]?.text().then(setImportText);
          }}
        />
        {importError && <p role="alert">{importError}</p>}
        <Button variant="primary" onClick={runImport}>
          Import drills
        </Button>
      </Dialog>
    </Stack>
  );
}
