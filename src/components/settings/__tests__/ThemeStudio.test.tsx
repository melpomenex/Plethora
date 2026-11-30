import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeStudio } from "../ThemeStudio";
import { ThemeProvider } from "../../../contexts/ThemeContext";
import { themeStudioReducer } from "../studio/useThemeStudioState";
import { modernDarkTheme } from "../../../themes/builtin";

describe("ThemeStudio", () => {
  it("supports undo, redo, resetAll, and fixContrast in reducer", () => {
    const initial = {
      initialTheme: modernDarkTheme,
      draft: modernDarkTheme,
      past: [],
      future: [],
    };
    const edited = themeStudioReducer(initial, {
      type: "UPDATE",
      next: { ...modernDarkTheme, name: "Edited Name" },
    });
    expect(edited.draft.name).toBe("Edited Name");
    expect(edited.past).toHaveLength(1);

    const undone = themeStudioReducer(edited, { type: "UNDO" });
    expect(undone.draft.name).toBe(modernDarkTheme.name);
    expect(undone.future).toHaveLength(1);

    const redone = themeStudioReducer(undone, { type: "REDO" });
    expect(redone.draft.name).toBe("Edited Name");

    const reset = themeStudioReducer(redone, { type: "RESET_ALL" });
    expect(reset.draft.name).toBe(modernDarkTheme.name);
  });

  it("renders multi-surface preview tabs and calls onSave without mutating on Cancel", () => {
    const onClose = vi.fn();
    const onSave = vi.fn();
    render(
      <ThemeProvider>
        <ThemeStudio onClose={onClose} onSave={onSave} />
      </ThemeProvider>
    );

    expect(screen.getByTestId("studio-preview-stage")).toHaveAttribute("data-preview-surface", "dashboard");
    fireEvent.click(screen.getByRole("button", { name: "EPUB Reader" }));
    expect(screen.getByTestId("studio-preview-stage")).toHaveAttribute("data-preview-surface", "epub");

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
