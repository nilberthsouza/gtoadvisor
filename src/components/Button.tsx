import type { ComponentProps } from "react";

export type ButtonVariant = "secondary" | "primary" | "nav";

type Props = ComponentProps<"button"> & { variant?: ButtonVariant };

export function Button({ variant = "secondary", type = "button", className, ...props }: Props) {
  const classes = ["button", `button-${variant}`, className].filter(Boolean).join(" ");
  return <button {...props} type={type} className={classes} />;
}
