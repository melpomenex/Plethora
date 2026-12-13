import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../lib/i18n";
import { invokeCommand, isTauri } from "../../lib/tauri";
import { readingUpgradeCalendar, type ReadingUpgradeRange } from "../../lib/readingContinuation/hostCalendar";
import { useQueueStore } from "../../stores/queueStore";

export function ReadingLibraryUpgrade() {
  const { t } = useI18n();
  const [available, setAvailable] = useState<ReadingUpgradeRange | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<"done" | "failed" | null>(null);
  const locked = useRef(false);
  useEffect(() => {
    if (!isTauri()) return;
    let mounted = true;
    void invokeCommand<ReadingUpgradeRange | null>("reading_library_upgrade_available").then(
      (available) => { if (mounted) setAvailable(available); }, () => {},
    );
    return () => { mounted = false; };
  }, []);
  if (!available && !note) return null;
  const upgrade = async () => {
    if (locked.current || !available) return;
    locked.current = true;
    setBusy(true);
    setNote(null);
    try {
      const { now, zone } = readingUpgradeCalendar(available);
      await invokeCommand<number>("upgrade_reading_library_on_device", { now, zone });
      setAvailable(null);
      setExpanded(false);
      setNote("done");
      const queue = useQueueStore.getState();
      queue.invalidateQueueGeneration();
      void queue.loadQueue().catch(() => {});
    } catch {
      setNote("failed");
    } finally {
      setBusy(false);
      locked.current = false;
    }
  };
  return <section className="shrink-0 border-b border-border bg-card px-4 py-2 text-sm">
    {available && !expanded && <button type="button" className="min-h-11 text-primary" onClick={() => setExpanded(true)}>
      {t("queue.upgradeReadingLibrary")}
    </button>}
    {available && expanded && <>
      <p className="mb-2">{t("queue.upgradeReadingLibraryHelp")}</p>
      <button type="button" className="min-h-11 px-3 text-primary" disabled={busy} onClick={() => void upgrade()}>
        {t("queue.upgradeReadingLibrary")}
      </button>
      <button type="button" className="min-h-11 px-3" disabled={busy} onClick={() => setExpanded(false)}>
        {t("common.cancel")}
      </button>
    </>}
    {note && <p role="status">{t(note === "done" ? "queue.upgradeReadingLibraryDone" : "queue.upgradeReadingLibraryFailed")}</p>}
  </section>;
}
