import { useEffect, useState } from "react";
import type { DocumentPosition } from "../../types/position";
import type { DocumentInitialJump } from "../../types/extractNavigation";
import { getReadingStopContext, submitReadingStopCommand } from "./commands";
import { readerCalendar } from "./hostCalendar";
import { createReaderStopSession } from "./readerSession";

async function open(documentId: string) {
  const initial = await getReadingStopContext(documentId);
  if (!initial) return null;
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

type Loaded = { id: string; session: Awaited<ReturnType<typeof open>>; failed?: boolean };
export function useReaderStopSession(documentId: string | undefined) {
  const [loaded, setLoaded] = useState<Loaded | undefined>();
  useEffect(() => {
    if (!documentId) { setLoaded(undefined); return; }
    let stale = false;
    void open(documentId).then(
      (session) => { if (!stale) setLoaded({ id: documentId, session }); },
      () => { if (!stale) setLoaded({ id: documentId, session: null, failed: true }); },
    );
    return () => { stale = true; };
  }, [documentId]);
  const result = loaded?.id === documentId ? loaded : undefined;
  return { session: result?.session, legacyAllowed: result?.session === null && !result.failed, failed: result?.failed };
}
