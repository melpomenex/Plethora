import { timePosition } from "../../types/position";

/** A paused/unstarted video still has a real start position. Do not mistake
 * its scroll container for a media timestamp or borrow time from another tab. */
export function videoReadingCheckpoint(
  documentId: string,
  sample: { documentId: string; seconds: number } | null,
  initialSeconds: number | undefined,
  saved: unknown,
) {
  const valid = (seconds: unknown): seconds is number =>
    typeof seconds === "number" && Number.isFinite(seconds) && seconds >= 0;
  if (sample?.documentId === documentId && valid(sample.seconds)) {
    return timePosition(sample.seconds);
  }
  if (valid(initialSeconds)) return timePosition(initialSeconds);
  if (typeof saved === "string") {
    try { saved = JSON.parse(saved); } catch { saved = null; }
  }
  if (saved && typeof saved === "object" && "type" in saved && saved.type === "time" &&
      "seconds" in saved && valid(saved.seconds)) {
    return timePosition(saved.seconds);
  }
  return timePosition(0);
}
