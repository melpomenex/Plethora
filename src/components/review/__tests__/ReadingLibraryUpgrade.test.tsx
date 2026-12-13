import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ReadingLibraryUpgrade } from "../ReadingLibraryUpgrade";

const mocks = vi.hoisted(() => ({ invoke: vi.fn(), reload: vi.fn(async () => {}), invalidate: vi.fn() }));
vi.mock("../../../lib/tauri", () => ({ isTauri: () => true, invokeCommand: mocks.invoke }));
vi.mock("../../../lib/i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("../../../stores/queueStore", () => ({
  useQueueStore: { getState: () => ({ loadQueue: mocks.reload, invalidateQueueGeneration: mocks.invalidate }) },
}));
vi.mock("../../../lib/readingContinuation/hostCalendar", () => ({
  readingUpgradeCalendar: () => ({ now: 0, zone: { name: "UTC" } }),
}));

it("does not upgrade on mount or first click, and refreshes the real queue after a successful explicit upgrade", async () => {
  mocks.invoke.mockResolvedValueOnce({ earliest: 0, latest: 0 }).mockResolvedValueOnce(1);
  render(<ReadingLibraryUpgrade />);
  fireEvent.click(await screen.findByRole("button", { name: "queue.upgradeReadingLibrary" }));
  expect(mocks.invoke.mock.calls).toEqual([["reading_library_upgrade_available"]]);
  expect(screen.getByText("queue.upgradeReadingLibraryHelp")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "queue.upgradeReadingLibrary" }));
  await waitFor(() => expect(mocks.reload).toHaveBeenCalledTimes(1));
  expect(mocks.invalidate).toHaveBeenCalledOnce();
  expect(mocks.invoke).toHaveBeenLastCalledWith("upgrade_reading_library_on_device", {
    now: 0, zone: { name: "UTC" },
  });
  expect(screen.getByRole("status")).toHaveTextContent("queue.upgradeReadingLibraryDone");
});
