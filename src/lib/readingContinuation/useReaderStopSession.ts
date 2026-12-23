import { useEffect, useState } from "react";
import type { DocumentPosition } from "../../types/position";
import type { DocumentInitialJump } from "../../types/extractNavigation";
import { attemptAutoUpgradeReadingLibrary } from "./autoUpgrade";
import { getReadingStopContext, submitReadingStopCommand } from "./commands";
import { READING_LIBRARY_CHANGED } from "./events";
import { readerCalendar } from "./hostCalendar";
import { createReaderStopSession } from "./readerSession";

type Context = NonNullable<Awaited<ReturnType<typeof getReadingStopContext>>>;

function open(documentId: string, initial: Context) {
  const calendar = readerCalendar();
  return {
    ...createReaderStopSession({ document: documentId, initial, calendar: readerCalendar, submit: submitReadingStopCommand }),
    initialJump: resumeJump(initial.position),
    priorPosition: initial.position,
    calendar,
    state: initial.state,
    standardRevisitDays: 7,
    // Keep the receipt (and Undo) in the visible reader instead of prematurely
    // granting/advancing an automatic queue turn.
    onCommitted: () => {},
  };
}

export function resumeJump(position?: DocumentPosition | null): DocumentInitialJump | undefined {
  switch (position?.type) {
    case "page": return { kind: "pdf", pageNumber: position.page };
    case "scroll": return { kind: "html", scrollPercent: position.percent };
    case "cfi": return { kind: "epub", cfi: position.cfi };
    default: return undefined;
  }
}

export { READING_LIBRARY_CHANGED } from "./events";

type Loaded = { id: string; session: ReturnType<typeof open> | null; failed?: boolean };

export function useReaderStopSession(documentId: string | undefined) {
  const [loaded, setLoaded] = useState<Loaded | undefined>();
  useEffect(() => {
    if (!documentId) { setLoaded(undefined); return; }
    let stale = false;
    let request = 0;
    let previous: Loaded["session"] = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(retry);
      const current = ++request;
      void getReadingStopContext(documentId).then(
        (context) => {
          if (stale || current !== request) return;
          const update = context && previous?.refresh(context);
          if (!context) {
            previous = null;
            // Automatically migrate eligible unmigrated libraries even when the
            // user opened a document directly without visiting the Reading queue tab.
            // On success, READING_LIBRARY_CHANGED triggers a refresh above.
            void attemptAutoUpgradeReadingLibrary();
          } else if (update === "busy") {
            // A local commit can overlap an invalidation. Keep its receipt and
            // reload on the next pass instead of applying a stale result.
            retry = setTimeout(refresh, 250);
            return;
          } else if (previous && update === "updated") {
            // The initial renderer jump belongs to this open, not to sync.
            previous = { ...previous, state: context.state, calendar: readerCalendar() };
          } else {
            previous = open(documentId, context);
            if (current !== 1) previous.initialJump = undefined;
          }
          setLoaded({ id: documentId, session: previous });
        },
        () => {
          if (stale || current !== request) return;
          previous = null;
          setLoaded({ id: documentId, session: null, failed: true });
        },
      );
    };
    const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel("plethora-reading-local") : null;
    channel?.addEventListener("message", refresh);
    window.addEventListener(READING_LIBRARY_CHANGED, refresh);
    window.addEventListener("focus", refresh);
    refresh();
    return () => {
      stale = true;
      clearTimeout(retry);
      channel?.close();
      window.removeEventListener(READING_LIBRARY_CHANGED, refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [documentId]);
  const result = loaded?.id === documentId ? loaded : undefined;
  return {
    session: result?.session,
    legacyAllowed: result?.session === null && !result.failed,
    failed: result?.failed,
    refresh: () => window.dispatchEvent(new Event(READING_LIBRARY_CHANGED)),
  };
}
