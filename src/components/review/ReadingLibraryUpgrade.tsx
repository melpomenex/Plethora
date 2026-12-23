import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../lib/i18n";
import { isTauri } from "../../lib/tauri";
import {
  attemptAutoUpgradeReadingLibrary,
  resetReadingLibraryAutoUpgradeForTests,
  runReadingLibraryUpgrade,
} from "../../lib/readingContinuation/autoUpgrade";
import type { ReadingUpgradeRange } from "../../lib/readingContinuation/hostCalendar";

export { resetReadingLibraryAutoUpgradeForTests };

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
      const result = await runReadingLibraryUpgrade(range);
      if (result.status === "upgraded") {
        setAvailable(null);
        setNote("done");
      } else if (result.status === "failed") {
        setAvailable(result.range);
        setNote("failed");
      }
    } finally {
      setBusy(false);
      locked.current = false;
    }
  };

  useEffect(() => {
    if (!isTauri()) return;
    let mounted = true;
    void attemptAutoUpgradeReadingLibrary().then((result) => {
      if (!mounted) return;
      if (result.status === "upgraded") {
        setAvailable(null);
        setNote("done");
      } else if (result.status === "failed") {
        setAvailable(result.range);
        setNote("failed");
      }
    });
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
