import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { ReadingLibraryUpgrade, resetReadingLibraryAutoUpgradeForTests } from "../ReadingLibraryUpgrade";
import { READING_LIBRARY_CHANGED } from "../../../lib/readingContinuation/events";

const mocks = vi.hoisted(() => ({ invoke: vi.fn(), reload: vi.fn(async () => {}), invalidate: vi.fn() }));
vi.mock("../../../lib/tauri", () => ({ isTauri: () => true, invokeCommand: mocks.invoke }));
vi.mock("../../../lib/i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("../../../stores/queueStore", () => ({
  useQueueStore: { getState: () => ({ loadQueue: mocks.reload, invalidateQueueGeneration: mocks.invalidate }) },
}));
vi.mock("../../../lib/readingContinuation/hostCalendar", () => ({
  readingUpgradeCalendar: () => ({ now: 0, zone: { name: "UTC" } }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  resetReadingLibraryAutoUpgradeForTests();
});

it("auto-upgrades the reading library on mount, refreshes the queue, and notifies open readers", async () => {
  const onChanged = vi.fn();
  window.addEventListener(READING_LIBRARY_CHANGED, onChanged);
  try {
    mocks.invoke.mockResolvedValueOnce({ earliest: 0, latest: 0 }).mockResolvedValueOnce(1);
    render(<ReadingLibraryUpgrade />);
    await waitFor(() => expect(mocks.reload).toHaveBeenCalledTimes(1));
    expect(mocks.invalidate).toHaveBeenCalledOnce();
    expect(mocks.invoke).toHaveBeenCalledWith("upgrade_reading_library_on_device", {
      now: 0,
      zone: { name: "UTC" },
    });
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent("queue.upgradeReadingLibraryDone");
  } finally {
    window.removeEventListener(READING_LIBRARY_CHANGED, onChanged);
  }
});
