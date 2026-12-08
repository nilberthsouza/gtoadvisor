import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export interface Tab {
  id: string;
  label: string;
  content: ReactNode;
}

interface Props {
  /** Accessible name of the tab list. */
  label: string;
  tabs: readonly [Tab, ...Tab[]];
}

/** Arrow keys move and select (automatic activation); the list is a single tab stop. */
export function Tabs({ label, tabs }: Props) {
  const prefix = useId();
  const [selectedId, setSelectedId] = useState(tabs[0].id);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const selected = tabs.find((tab) => tab.id === selectedId) ?? tabs[0];

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const current = tabs.indexOf(selected);
    const target: Record<string, number> = {
      ArrowRight: (current + 1) % tabs.length,
      ArrowLeft: (current - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    const index = target[event.key];
    const next = index === undefined ? undefined : tabs[index];
    if (!next) return;
    event.preventDefault();
    setSelectedId(next.id);
    buttons.current.get(next.id)?.focus();
  };

  return (
    <div className="tabs">
      <div role="tablist" aria-label={label} className="tab-list">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            ref={(element) => {
              if (!element) return;
              buttons.current.set(tab.id, element);
              return () => {
                buttons.current.delete(tab.id);
              };
            }}
            type="button"
            role="tab"
            id={`${prefix}-tab-${tab.id}`}
            aria-selected={tab === selected}
            aria-controls={tab === selected ? `${prefix}-panel` : undefined}
            tabIndex={tab === selected ? 0 : -1}
            className="tab"
            onClick={() => setSelectedId(tab.id)}
            onKeyDown={onKeyDown}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`${prefix}-panel`}
        aria-labelledby={`${prefix}-tab-${selected.id}`}
        // The panel is a tab stop so text-only content is reachable by keyboard.
        tabIndex={0}
        className="tab-panel"
      >
        {selected.content}
      </div>
    </div>
  );
}
