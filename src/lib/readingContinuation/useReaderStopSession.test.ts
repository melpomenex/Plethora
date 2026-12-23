import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { initial } from "./model";
import { attemptAutoUpgradeReadingLibrary } from "./autoUpgrade";
import { getReadingStopContext, submitReadingStopCommand } from "./commands";
import type { ReaderContext } from "./storage";
import { READING_LIBRARY_CHANGED, useReaderStopSession } from "./useReaderStopSession";

vi.mock("./autoUpgrade", () => ({
  attemptAutoUpgradeReadingLibrary: vi.fn(async () => ({ status: "unavailable" })),
}));

vi.mock("./commands", () => ({
  getReadingStopContext: vi.fn(),
  submitReadingStopCommand: vi.fn(),
}));

const context: ReaderContext = {
  owner: "owner",
  generation: "generation",
  revision: "source-revision",
  currentRequest: null,
  position: { type: "page", page: 2 },
  state: initial(),
  heads: {},
};

describe("reader scheduling capability", () => {
  it("stays fenced until lookup confirms a legacy owner or a usable projection", async () => {
    vi.mocked(getReadingStopContext).mockRejectedValueOnce(new Error("Reading schedule is unavailable"));
    const { result } = renderHook(() => useReaderStopSession("document"));
    expect(result.current.legacyAllowed).toBe(false);
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current.legacyAllowed).toBe(false);

    vi.mocked(getReadingStopContext).mockResolvedValueOnce(context);
    act(() => window.dispatchEvent(new Event(READING_LIBRARY_CHANGED)));
    await waitFor(() => expect(result.current.session?.state).toEqual(context.state));
    expect(result.current.legacyAllowed).toBe(false);
    expect(result.current.session?.initialJump).toBeUndefined();
  });

  it("refreshes the remote context without changing the renderer jump or losing local Undo", async () => {
    const actor = "reader";
    const localHead = ["1", actor, "1"] as const;
    const remoteHead = ["2", "peer", "1"] as const;
    const localState = { ...context.state, priority: 20 };
    const remoteState = { ...localState, done: true };
    vi.mocked(getReadingStopContext).mockResolvedValueOnce(context);
    vi.mocked(submitReadingStopCommand).mockResolvedValueOnce({
      key: [...localHead], before: context.state, after: localState,
    });
    const { result } = renderHook(() => useReaderStopSession("document"));
    await waitFor(() => expect(result.current.session?.state).toEqual(context.state));
    const jump = result.current.session?.initialJump;
    expect(jump).toMatchObject({ kind: "pdf", pageNumber: 2 });
    await result.current.session?.commit("local", { Priority: 20 }, () => null);

    vi.mocked(getReadingStopContext).mockResolvedValueOnce({
      ...context,
      state: remoteState,
      position: { type: "page", page: 12 },
      heads: { priority: [[...localHead]], done: [[...remoteHead]] },
    });
    act(() => window.dispatchEvent(new Event(READING_LIBRARY_CHANGED)));
    await waitFor(() => expect(result.current.session?.state).toEqual(remoteState));
    expect(result.current.session?.initialJump).toBe(jump);
    vi.mocked(submitReadingStopCommand).mockResolvedValueOnce({
      key: ["3", actor, "2"], before: remoteState, after: { ...remoteState, priority: 0 },
    });
    await result.current.session?.undo("undo", "local");
    expect(submitReadingStopCommand).toHaveBeenLastCalledWith(expect.objectContaining({
      mutation: { Undo: "local" },
      expected: [[...localHead]],
    }));
  });

  it("triggers automatic library upgrade when opening a document on an unmigrated library", async () => {
    vi.mocked(attemptAutoUpgradeReadingLibrary).mockClear();
    vi.mocked(getReadingStopContext).mockResolvedValueOnce(null);
    const { result } = renderHook(() => useReaderStopSession("legacy-doc"));
    await waitFor(() => expect(result.current.legacyAllowed).toBe(true));
    expect(attemptAutoUpgradeReadingLibrary).toHaveBeenCalledTimes(1);
  });
});
