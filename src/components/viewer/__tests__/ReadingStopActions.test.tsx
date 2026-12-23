import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useShortcutStore } from "../../common/KeyboardShortcuts";
import { ReadingStopActions, type ReadingStopReceipt } from "../ReadingStopActions";
import { Calendar } from "../../../lib/readingContinuation/calendar";
import { decide, initial, type State } from "../../../lib/readingContinuation/model";

const now = Date.parse("2026-12-12T12:00Z");
const from = Date.parse("2026-12-10T00:00Z");
const calendar = new Calendar(now, {
  name: "UTC",
  version: "fixture",
  from,
  until: Date.parse("2028-01-01T00:00Z"),
  offsets: [[from, 0]],
});

function harness(state = initial(), compact = false) {
  const onCommitted = vi.fn();
  const commit = vi.fn(async (requestId: string, action: Parameters<typeof decide>[1]) => ({
    requestId,
    state: decide(state, action, calendar, ["1", "actor", "1"]),
  }));
  const undo = vi.fn(async (requestId: string) => ({ requestId, state }));
  const createRequestId = vi.fn().mockReturnValueOnce("req-1").mockReturnValueOnce("req-2");
  render(
    <ReadingStopActions
      calendar={calendar}
      state={state}
      standardRevisitDays={7}
      compact={compact}
      commit={commit}
      undo={undo}
      onCommitted={onCommitted}
      createRequestId={createRequestId}
    />
  );
  return { commit, undo, onCommitted, createRequestId };
}

describe("reading stop controls", () => {
  it.each([
    ["1", "Continue later", "Continue"],
    ["2", "Skip for now", "Skip"],
    ["3", "Done reading", { Flag: ["done", true] }],
    ["4", "Available now", { Pick: calendar.today }],
  ] as const)("shows and runs Alt+%s for %s", async (key, name, action) => {
    const { commit, onCommitted } = harness();
    expect(screen.getByRole("button", { name })).toHaveAttribute("title", `${name} (Alt+${key})`);
    fireEvent.keyDown(window, { key, altKey: true });
    expect(commit).toHaveBeenCalledExactlyOnceWith("req-1", action);
    await waitFor(() => expect(onCommitted).toHaveBeenCalledTimes(1));
  });

  it("opens the compact date choices inside the sheet without committing and ignores typing and repeats", async () => {
    const { commit } = harness(initial(), true);
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    const change = await screen.findByRole("button", { name: /Change date/i });
    fireEvent.click(change);
    expect(change).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(document.querySelector("input[type=date]")!, { key: "2", altKey: true });
    fireEvent.keyDown(window, { key: "1", altKey: true, repeat: true });
    expect(commit).not.toHaveBeenCalled();
  });

  it("recognizes Option plus a number even when the keyboard produces a symbol", async () => {
    const { commit, onCommitted } = harness();
    fireEvent.keyDown(window, { key: "¡", code: "Digit1", altKey: true });
    await waitFor(() => expect(onCommitted).toHaveBeenCalledTimes(1));
    expect(commit).toHaveBeenCalledExactlyOnceWith("req-1", "Continue");
  });

  it("updates the hint and binding together when remapped", async () => {
    const { commit, onCommitted } = harness();
    const store = useShortcutStore.getState();
    try {
      act(() => store.updateShortcut("readingStop.skip", { key: "x" }));
      expect(screen.getByRole("button", { name: "Skip for now" })).toHaveAttribute("title", "Skip for now (X)");
      fireEvent.keyDown(window, { key: "2", altKey: true });
      expect(commit).not.toHaveBeenCalled();
      fireEvent.keyDown(window, { key: "x" });
      await waitFor(() => expect(onCommitted).toHaveBeenCalledTimes(1));
      expect(commit).toHaveBeenCalledExactlyOnceWith("req-1", "Skip");
    } finally {
      act(() => store.resetShortcut("readingStop.skip"));
    }
  });


  it("commits once at an ordinary stop, then announces tomorrow and advances once", async () => {
    const { commit, onCommitted } = harness();
    let resolve!: (receipt: ReadingStopReceipt) => void;
    commit.mockImplementationOnce(
      () =>
        new Promise((res) => {
          resolve = res;
        })
    );
    const button = screen.getByRole("button", { name: "Continue later" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(commit).toHaveBeenCalledExactlyOnceWith("req-1", "Continue");
    expect(onCommitted).not.toHaveBeenCalled();
    await act(async () =>
      resolve({
        requestId: "req-1",
        state: decide(initial(), "Continue", calendar, ["1", "actor", "1"]),
      })
    );
    expect(screen.getByRole("status")).toHaveTextContent("Available tomorrow");
    expect(onCommitted).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: /again|hard|good|easy/i })).toBeNull();
  });

  it("stays in place on failure and retries the same request ID", async () => {
    const { commit, onCommitted, createRequestId } = harness();
    commit.mockRejectedValueOnce(new Error("injected checkpoint failure"));
    fireEvent.click(screen.getByRole("button", { name: "Continue later" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("still open");
    expect(onCommitted).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Continue later" }));
    await waitFor(() => expect(onCommitted).toHaveBeenCalledTimes(1));
    expect(commit.mock.calls).toEqual([
      ["req-1", "Continue"],
      ["req-1", "Continue"],
    ]);
    expect(createRequestId).toHaveBeenCalledTimes(1);
  });

  it("preserves an exact existing future date on Continue and uses guarded Undo without advancing", async () => {
    const state: State = decide(initial(), { Pick: "2026-12-18" }, calendar, ["1", "actor", "1"]);
    const { undo, onCommitted } = harness(state);
    fireEvent.click(screen.getByRole("button", { name: "Continue later" }));
    expect(await screen.findByRole("button", { name: "Undo" })).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("Available 2026-12-18");
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("undone"));
    expect(undo).toHaveBeenCalledExactlyOnceWith("req-2", "req-1");
    expect(onCommitted).toHaveBeenCalledTimes(1);
  });

  it("opens the picker for an undated source, closes on Escape, and chooses Today explicitly", async () => {
    const { commit } = harness();
    const change = screen.getByRole("button", { name: "Change date" });
    fireEvent.click(change);
    const today = screen.getByRole("button", { name: "Today (2026-12-12)" });
    fireEvent.keyDown(today, { key: "Escape" });
    expect(change).toHaveFocus();
    expect(commit).not.toHaveBeenCalled();
    fireEvent.click(change);
    fireEvent.click(screen.getByRole("button", { name: "Today (2026-12-12)" }));
    await waitFor(() =>
      expect(commit).toHaveBeenCalledExactlyOnceWith("req-1", { Pick: "2026-12-12" })
    );
  });

  it("renders a compact split pill and bottom action sheet on mobile", async () => {
    const state = decide(initial(), { Pick: "2026-12-18" }, calendar, ["1", "actor", "1"]);
    const { commit, onCommitted } = harness(state, true);
    expect(document.documentElement.dataset.readingStopPill).toBe("true");
    // Only the primary Continue later pill action and More chevron are visible before opening the sheet.
    expect(screen.getByRole("button", { name: "Continue later" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Available now" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Change date" })).toBeNull();

    const more = screen.getByRole("button", { name: "More" });
    fireEvent.click(more);
    expect(await screen.findByRole("button", { name: /Skip for now/i })).toBeVisible();
    expect(screen.getByRole("button", { name: /Done reading/i })).toBeVisible();
    expect(screen.getByRole("button", { name: /Available now/i })).toBeVisible();

    const change = screen.getByRole("button", { name: /Change date/i });
    fireEvent.click(change);
    expect(screen.getByRole("group", { name: "Choose reading date" })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: /Available now/i }));
    await waitFor(() => expect(onCommitted).toHaveBeenCalledTimes(1));
    expect(commit).toHaveBeenCalledExactlyOnceWith("req-1", { Pick: "2026-12-12" });
    expect(screen.getByRole("status")).toHaveTextContent("Available now");
    expect(screen.getByRole("button", { name: "Undo" })).toBeVisible();
  });

  it("shows on-demand offer explanation and Reopen/Suspend alongside Undo without numeric grades", async () => {
    const onReopen = vi.fn();
    const onSuspend = vi.fn();
    const state = initial();
    const commit = vi.fn(async (requestId: string, action: Parameters<typeof decide>[1]) => ({
      requestId,
      state: decide(state, action, calendar, ["1", "actor", "1"]),
    }));
    render(
      <ReadingStopActions
        calendar={calendar}
        state={state}
        standardRevisitDays={7}
        offerReason="fair"
        commit={commit}
        undo={vi.fn()}
        onCommitted={vi.fn()}
        onReopen={onReopen}
        onSuspend={onSuspend}
        createRequestId={() => "req-1"}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Why this?" }));
    expect(screen.getByText("Waiting its turn")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Skip for now" }));
    fireEvent.click(await screen.findByRole("button", { name: "Reopen" }));
    fireEvent.click(screen.getByRole("button", { name: "Suspend" }));
    expect(onReopen).toHaveBeenCalledTimes(1);
    expect(onSuspend).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: /^[1-4]$/ })).toBeNull();
  });
});
