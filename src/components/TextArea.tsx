import type { ComponentProps } from "react";
import { Field, type FieldProps } from "./Field";

type Props = Omit<ComponentProps<"textarea">, "id"> & FieldProps;

export function TextArea({ label, hint, error, rows = 8, ...props }: Props) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(control) => <textarea {...props} {...control} rows={rows} />}
    </Field>
  );
}
