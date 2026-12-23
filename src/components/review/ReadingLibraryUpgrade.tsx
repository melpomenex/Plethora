import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../lib/i18n";
import { invokeCommand, isTauri } from "../../lib/tauri";
import { READING_LIBRARY_CHANGED } from "../../lib/readingContinuation/events";
import { readingUpgradeCalendar, type ReadingUpgradeRange } from "../../lib/readingContinuation/hostCalendar";
import { useQueueStore } from "../../stores/queueStore";

let sessionAutoUpgradeAttempted = false;

export function resetReadingLibraryAutoUpgradeForTests() {
  sessionAutoUpgradeAttempted = false;
}

export function ReadingLibraryUpgrade() {
  const { t } = useI18n();
  const [available, setAvailable] = useState<ReadingUpgradeRange | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<"done" | "failed" | null>(null);
  const locked = useRef(false);

  const runUpgrade = async (range: ReadingUpgradeRange) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setNote(null);
    try {
      const { now, zone } = readingUpgradeCalendar(range);
      await invokeCommand<number>("upgrade_reading_library_on_device", { now, zone });
      setAvailable(null);
      setNote("done");
      const queue = useQueueStore.getState();
      queue.invalidateQueueGeneration();
      void queue.loadQueue().catch(() => {});
      window.dispatchEvent(new Event(READING_LIBRARY_CHANGED));
    } catch {
      setNote("failed");
    } finally {
      setBusy(false);
      locked.current = false;
    }
  };

  useEffect(() => {
    if (!isTauri()) return;
    let mounted = true;
    void invokeCommand<ReadingUpgradeRange | null>("reading_library_upgrade_available").then(
      (range) => {
        if (!mounted || !range) return;
        setAvailable(range);
        if (!sessionAutoUpgradeAttempted) {
          sessionAutoUpgradeAttempted = true;
          void runUpgrade(range);
        }
      },
      () => {},
    );
    return () => {
      mounted = false;
    };
  }, []);

  // Only surface UI if an automatic upgrade failed and needs manual retry,
  // or briefly announce completion.
  if (!note) return null;

  return (
    <section className="shrink-0 border-b border-border bg-card px-4 py-2 text-sm flex items-center justify-between gap-2">
      <p role="status">
        {t(note === "done" ? "queue.upgradeReadingLibraryDone" : "queue.upgradeReadingLibraryFailed")}
      </p>
      {note === "failed" && available && (
        <button
          type="button"
          className="min-h-11 px-3 text-primary font-medium"
          disabled={busy}
          onClick={() => void runUpgrade(available)}
        >
          {t("common.retry")}
        </button>
      )}
    </section>
  );
}
