import { Stack } from "../../components/Stack";
import { Table, type Column } from "../../components/Table";
import { COMMANDS, type Command } from "../../shortcuts/commands";

const columns: Column<Command>[] = [
  { header: "Action", cell: (command) => command.description },
  {
    header: "Keys",
    cell: (command) =>
      command.keys.map((key) => (
        <kbd key={key} className="key">
          {key}
        </kbd>
      )),
  },
  {
    header: "Status",
    cell: (command) => (command.available ? "Available" : "Planned"),
  },
];

interface Props {
  singleKeys: boolean;
  onSingleKeysChange: (enabled: boolean) => void;
}

export function ShortcutReference({ singleKeys, onSingleKeysChange }: Props) {
  return (
    <Stack>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={singleKeys}
          onChange={(event) => onSingleKeysChange(event.target.checked)}
        />
        Single-key shortcuts
      </label>
      <Table caption="Keyboard shortcuts" columns={columns} rows={COMMANDS} rowKey={(c) => c.id} />
    </Stack>
  );
}
