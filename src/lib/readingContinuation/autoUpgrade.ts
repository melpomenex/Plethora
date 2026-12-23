import { invokeCommand, isTauri } from "../tauri";
import { READING_LIBRARY_CHANGED } from "./events";
import { readingUpgradeCalendar, type ReadingUpgradeRange } from "./hostCalendar";
import { useQueueStore } from "../../stores/queueStore";

export type ReadingUpgradeResult =
  | { status: "upgraded" }
  | { status: "unavailable" }
  | { status: "failed"; range: ReadingUpgradeRange };

let sessionAutoUpgradeAttempted = false;
let inFlightUpgrade: Promise<ReadingUpgradeResult> | null = null;

export function resetReadingLibraryAutoUpgradeForTests(): void {
  sessionAutoUpgradeAttempted = false;
  inFlightUpgrade = null;
}

export async function runReadingLibraryUpgrade(
  range: ReadingUpgradeRange,
): Promise<ReadingUpgradeResult> {
  if (inFlightUpgrade) return inFlightUpgrade;
  const task = (async (): Promise<ReadingUpgradeResult> => {
    try {
      const { now, zone } = readingUpgradeCalendar(range);
      await invokeCommand<number>("upgrade_reading_library_on_device", { now, zone });
      const queue = useQueueStore.getState();
      queue.invalidateQueueGeneration();
      void queue.loadQueue().catch(() => {});
      window.dispatchEvent(new Event(READING_LIBRARY_CHANGED));
      return { status: "upgraded" };
    } catch {
      return { status: "failed", range };
    } finally {
      inFlightUpgrade = null;
    }
  })();
  inFlightUpgrade = task;
  return task;
}

/**
 * Checks whether an unmigrated local reading library is eligible for the new
 * reading-continuation UX (`Continue later` pill instead of legacy rating orbs)
 * and upgrades it at most once per session automatically.
 */
export async function attemptAutoUpgradeReadingLibrary(): Promise<ReadingUpgradeResult> {
  if (!isTauri()) return { status: "unavailable" };
  if (inFlightUpgrade) return inFlightUpgrade;
  if (sessionAutoUpgradeAttempted) return { status: "unavailable" };
  sessionAutoUpgradeAttempted = true;
  try {
    const range = await invokeCommand<ReadingUpgradeRange | null>(
      "reading_library_upgrade_available",
    );
    if (!range) return { status: "unavailable" };
    return await runReadingLibraryUpgrade(range);
  } catch {
    return { status: "unavailable" };
  }
}
