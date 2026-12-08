import type { ReactNode } from "react";
import { Tabs } from "../../components/Tabs";
import { ShortcutReference } from "./ShortcutReference";

interface Props {
  storage: ReactNode;
  singleKeys: boolean;
  onSingleKeysChange: (enabled: boolean) => void;
}

export function SettingsView({ storage, ...shortcuts }: Props) {
  return (
    <Tabs
      label="Settings"
      tabs={[
        { id: "storage", label: "Storage", content: storage },
        {
          id: "shortcuts",
          label: "Keyboard shortcuts",
          content: <ShortcutReference {...shortcuts} />,
        },
      ]}
    />
  );
}
