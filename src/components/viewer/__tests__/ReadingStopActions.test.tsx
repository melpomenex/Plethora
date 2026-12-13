import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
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

function harness(state = initial()) {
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
      commit={commit}
      undo={undo}
      onCommitted={onCommitted}
      createRequestId={createRequestId}
    />
  );
  return { commit, undo, onCommitted, createRequestId };
}

describe("reading stop controls", () => {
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
