import { pagePosition, scrollPosition, type DocumentPosition } from "../../types/position";

interface ReaderScrollSample {
  pageNumber: number;
  scrollPercent: number;
  clientHeight?: number;
}

/** Convert a measured reader sample, never an empty loader or a media/EPUB position. */
export function readerScrollCheckpoint(
  type: string | undefined,
  state: ReaderScrollSample | null | undefined,
): DocumentPosition | null {
  if (!state || !Number.isFinite(state.clientHeight) || (state.clientHeight ?? 0) <= 0) return null;
  if (type === "pdf") {
    return Number.isSafeInteger(state.pageNumber) && state.pageNumber > 0
      ? pagePosition(state.pageNumber) : null;
  }
  if (type !== "html" && type !== "markdown" && type !== "other" && type !== "txt" && type !== "text") {
    return null;
  }
  if (!Number.isFinite(state.scrollPercent)) return null;
  if (state.scrollPercent < 0 || state.scrollPercent > 100) return null;
  return scrollPosition(state.scrollPercent);
}
