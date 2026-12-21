import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { getShortcutCombo, useShortcutStore } from "../../common/KeyboardShortcuts";
import { KeyboardShortcutSettings } from "../KeyboardShortcutsSettings";

it("groups reading actions together and records a replacement shortcut", () => {
  render(<KeyboardShortcutSettings onChange={vi.fn()} />);
  expect(screen.getByRole("heading", { name: "Reading actions" })).toBeVisible();
  for (const label of ["Continue later", "Skip for now", "Done reading", "Available now", "Change date"]) {
    expect(screen.getByText(label)).toBeVisible();
  }
  try {
    fireEvent.click(screen.getByRole("button", { name: "Alt+1" }));
    fireEvent.keyDown(window, { key: "x", altKey: true });
    expect(getShortcutCombo("readingStop.continue")).toMatchObject({ key: "x", alt: true });
    expect(screen.getByRole("button", { name: "Alt+X" })).toBeVisible();
  } finally {
    act(() => useShortcutStore.getState().resetShortcut("readingStop.continue"));
  }
});
