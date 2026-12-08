import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Panel } from "../../src/components/Panel";
import { Stack } from "../../src/components/Stack";

describe("layout primitives", () => {
  it("Panel is a region named by its heading", () => {
    render(<Panel title="Local storage">Ready</Panel>);
    expect(screen.getByRole("region", { name: "Local storage" })).toHaveTextContent("Ready");
    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent("Local storage");
  });

  it("Stack is vertical by default and can be a row", () => {
    const { container, rerender } = render(<Stack>a</Stack>);
    expect(container.firstChild).toHaveClass("stack");
    expect(container.firstChild).not.toHaveClass("stack-row");
    rerender(<Stack row>a</Stack>);
    expect(container.firstChild).toHaveClass("stack", "stack-row");
  });
});
