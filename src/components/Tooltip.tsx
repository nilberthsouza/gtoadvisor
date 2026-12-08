import { cloneElement, useEffect, useId, useState, type ReactElement } from "react";

interface Props {
  text: string;
  /** A focusable element, so keyboard users get the tooltip too. */
  children: ReactElement<{ "aria-describedby"?: string }>;
}

/** Shows on hover and focus, can be hovered, and is dismissed with Escape (WCAG 1.4.13). */
export function Tooltip({ text, children }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Only the tooltip reacts: an enclosing dialog stays open.
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("keydown", dismiss, true);
    return () => document.removeEventListener("keydown", dismiss, true);
  }, [open]);

  return (
    <span
      className="tooltip"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {cloneElement(children, { "aria-describedby": id })}
      <span role="tooltip" id={id} className="tooltip-text" hidden={!open}>
        {text}
      </span>
    </span>
  );
}
