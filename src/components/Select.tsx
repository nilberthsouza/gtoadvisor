import type { ComponentProps } from "react";
import { Field, type FieldProps } from "./Field";

type Props = Omit<ComponentProps<"select">, "id" | "children"> &
  FieldProps & { options: readonly { value: string; label: string }[] };

/** Dropdown. Native, so keyboard and screen reader behavior come from the platform. */
export function Select({ label, hint, error, options, ...props }: Props) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(control) => (
        <select {...props} {...control}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}
