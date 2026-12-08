import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TextField } from "../../src/components/TextField";

describe("TextField", () => {
  it("links the visible label to the input", () => {
    render(<TextField label="Name" />);
    expect(screen.getByRole("textbox", { name: "Name" })).not.toHaveAttribute("aria-invalid");
  });

  it("describes the input with its hint", () => {
    render(<TextField label="Name" hint="Shown in lists" />);
    expect(screen.getByRole("textbox")).toHaveAccessibleDescription("Shown in lists");
  });

  it("marks the input invalid and describes the error", () => {
    render(<TextField label="Name" error="Name is required" />);
    const input = screen.getByRole("textbox");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Name is required");
  });

  it("gives two fields distinct ids", () => {
    render(
      <>
        <TextField label="A" />
        <TextField label="B" />
      </>,
    );
    expect(screen.getByLabelText("A").id).not.toBe(screen.getByLabelText("B").id);
  });
});
