import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ReadingConflictBanner } from "../ReadingConflictBanner";
import { initial } from "../../../lib/readingContinuation/model";
import { type ReadingConflictDescriptor } from "../../../lib/readingContinuation/conflicts";

describe("ReadingConflictBanner", () => {
  it("renders competing options and passes all observedHeads on resolution", () => {
    const conflicts: ReadingConflictDescriptor[] = [
      {
        field: "intent",
        observedHeads: [
          ["2", "laptop", "1"],
          ["3", "phone", "1"],
        ],
        options: [
          {
            key: ["2", "laptop", "1"],
            actor: "laptop",
            label: "Pick: 1970-01-05",
            summary: "Pick 1970-01-05 (UTC)",
            state: initial(),
            compensation: false,
          },
          {
            key: ["3", "phone", "1"],
            actor: "phone",
            label: "Continue: 1970-01-02",
            summary: "Continue 1970-01-02 (UTC)",
            state: initial(),
            compensation: false,
          },
        ],
      },
    ];
    const onResolve = vi.fn();
    render(<ReadingConflictBanner conflicts={conflicts} onResolve={onResolve} />);

    expect(screen.getByRole("region", { name: "Reading schedule conflicts" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Conflicting reading update detected");

    const btn = screen.getByRole("button", { name: /Keep Pick: 1970-01-05 \(laptop\)/ });
    fireEvent.click(btn);

    expect(onResolve).toHaveBeenCalledTimes(1);
    expect(onResolve).toHaveBeenCalledWith(
      "intent",
      conflicts[0].options[0],
      conflicts[0].observedHeads
    );
  });

  it("renders nothing when there are no conflicts", () => {
    const { container } = render(<ReadingConflictBanner conflicts={[]} onResolve={vi.fn()} />);
    expect(container.innerHTML).toBe("");
  });
});
