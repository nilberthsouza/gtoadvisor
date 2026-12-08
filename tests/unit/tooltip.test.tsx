import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Tooltip } from "../../src/components/Tooltip";

function setup() {
  render(
    <Tooltip text="Hide the navigation">
      <button type="button">Focus</button>
    </Tooltip>,
  );
  return screen.getByRole("button");
}

const visible = () => screen.queryByRole("tooltip") !== null;

describe("Tooltip", () => {
  it("describes the trigger even while hidden", () => {
    expect(setup()).toHaveAccessibleDescription("Hide the navigation");
    expect(visible()).toBe(false);
  });

  it("shows on keyboard focus and hides on blur", () => {
    const button = setup();
    fireEvent.focus(button);
    expect(visible()).toBe(true);
    fireEvent.blur(button);
    expect(visible()).toBe(false);
  });

  it("shows on hover and stays while the pointer is over the tooltip", () => {
    const button = setup();
    fireEvent.mouseEnter(button.parentElement!);
    fireEvent.mouseOver(screen.getByRole("tooltip"));
    expect(visible()).toBe(true);
    fireEvent.mouseLeave(button.parentElement!);
    expect(visible()).toBe(false);
  });

  it("is dismissed by Escape, which does not reach anything else", () => {
    const button = setup();
    fireEvent.focus(button);
    expect(fireEvent.keyDown(button, { key: "Escape" })).toBe(false); // prevented
    expect(visible()).toBe(false);
    expect(fireEvent.keyDown(button, { key: "Escape" })).toBe(true);
  });
});
