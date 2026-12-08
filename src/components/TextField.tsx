import type { ComponentProps } from "react";
import { Field, type FieldProps } from "./Field";

type Props = Omit<ComponentProps<"input">, "id"> & FieldProps;

export function TextField({ label, hint, error, type = "text", ...props }: Props) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(control) => <input {...props} {...control} type={type} />}
    </Field>
  );
}
