import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Select } from "../../src/components/Select";

const options = [
  { value: "cash", label: "Cash" },
  { value: "mtt", label: "MTT" },
];

describe("Select", () => {
  it("is a native dropdown linked to its label", () => {
    render(<Select label="Format" options={options} />);
    expect(screen.getByRole("combobox", { name: "Format" }).tagName).toBe("SELECT");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Cash", "MTT"]);
  });

  it("reports changes", () => {
    const onChange = vi.fn();
    render(<Select label="Format" options={options} onChange={(e) => onChange(e.target.value)} />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "mtt" } });
    expect(onChange).toHaveBeenCalledWith("mtt");
  });

  it("describes errors", () => {
    render(<Select label="Format" options={options} error="Pick a format" />);
    expect(screen.getByRole("combobox")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("combobox")).toHaveAccessibleDescription("Pick a format");
  });
});
