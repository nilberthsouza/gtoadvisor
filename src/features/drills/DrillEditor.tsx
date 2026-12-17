import { useState } from "react";
import { Button } from "../../components/Button";
import { ChoiceGroup } from "../../components/ChoiceGroup";
import { Panel } from "../../components/Panel";
import { Select } from "../../components/Select";
import { TextField } from "../../components/TextField";
import {
  normalizeTags,
  SPOTS,
  TAG_COLORS,
  type DrillDraft,
  type Tag,
  type TagColor,
} from "../../core/drills/drill";
import type { RngMode } from "../../core/training/rng";
import { TagChip } from "./TagChip";

const MODES = [
  { value: "off" as RngMode, label: "Off" },
  { value: "high" as RngMode, label: "High" },
  { value: "low" as RngMode, label: "Low" },
];

interface Props {
  title: string;
  drill: DrillDraft;
  onSave: (drill: DrillDraft) => void;
  onCancel: () => void;
}

export function DrillEditor({ title, drill, onSave, onCancel }: Props) {
  const [name, setName] = useState(drill.name);
  const [description, setDescription] = useState(drill.description);
  const [spot, setSpot] = useState(drill.configuration.spot);
  const [rng, setRng] = useState(drill.configuration.rng);
  const [seed, setSeed] = useState(
    drill.configuration.seed === null ? "" : String(drill.configuration.seed),
  );
  const [tags, setTags] = useState<Tag[]>(drill.tags);
  const [tagName, setTagName] = useState("");
  const [color, setColor] = useState<TagColor>("gray");
  const [error, setError] = useState<string | null>(null);

  // A tag typed but not added yet is kept when saving.
  const withTyped = () => normalizeTags([...tags, { name: tagName, color }]);

  const save = () => {
    const text = seed.trim();
    if (name.trim() === "") return setError("A drill needs a name.");
    if (text !== "" && !(/^-?\d+$/.test(text) && Number.isSafeInteger(Number(text)))) {
      return setError("Seed must be a whole number.");
    }
    onSave({
      id: drill.id,
      name: name.trim(),
      description: description.trim(),
      configuration: { version: 1, spot, rng, seed: text === "" ? null : Number(text) },
      tags: withTyped(),
    });
  };

  return (
    <Panel title={title}>
      <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} />
      <TextField
        label="Description"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <Select
        label="Spot"
        options={SPOTS.map(({ id, label }) => ({ value: id, label }))}
        value={spot}
        onChange={(e) => setSpot(e.target.value)}
      />
      <ChoiceGroup legend="Opponent randomness" options={MODES} value={rng} onChange={setRng} />
      <TextField
        label="Seed"
        hint="Optional. The same seed deals the same hands."
        inputMode="numeric"
        value={seed}
        onChange={(e) => setSeed(e.target.value)}
      />
      <div className="toolbar">
        {tags.map((tag) => (
          <Button
            key={tag.name}
            aria-label={`Remove tag ${tag.name}`}
            onClick={() => setTags(tags.filter((other) => other.name !== tag.name))}
          >
            <TagChip tag={tag} />×
          </Button>
        ))}
      </div>
      <div className="toolbar">
        <TextField label="New tag" value={tagName} onChange={(e) => setTagName(e.target.value)} />
        <Select
          label="Tag color"
          options={TAG_COLORS.map((value) => ({ value, label: value }))}
          value={color}
          onChange={(e) => setColor(e.target.value as TagColor)}
        />
        <Button
          onClick={() => {
            setTags(withTyped());
            setTagName("");
          }}
        >
          Add tag
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="toolbar">
        <Button variant="primary" onClick={save}>
          Save drill
        </Button>
        <Button onClick={onCancel}>Cancel</Button>
      </div>
    </Panel>
  );
}
