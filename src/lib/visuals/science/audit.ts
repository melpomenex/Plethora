// Closed fields only. Never include prompts, labels, issue strings, image data or provider IDs.
export type VisualAudit = {
  version: 1;
  reason?: VisualReason;
  delivery: "withheld" | "text" | "first" | "repaired" | "cancelled";
  coverage: "partial" | "unavailable";
  review: "none" | "attempted" | "accepted";
  candidates: number;
  reviews: number;
  repairs: number;
  images: number;
  elapsedMs: number;
  extraCalls: number;
  reservedOutput: number;
  reportedOutput: number;
  reportedInput: number;
  missingUsage: number;
};
export function newAudit(): VisualAudit {
  return {
    version: 1,
    delivery: "withheld",
    coverage: "unavailable",
    review: "none",
    candidates: 0,
    reviews: 0,
    repairs: 0,
    images: 0,
    elapsedMs: 0,
    extraCalls: 0,
    reservedOutput: 0,
    reportedOutput: 0,
    reportedInput: 0,
    missingUsage: 0,
  };
}

export type VisualReason =
  | "ineligible_context"
  | "reviewer_unavailable"
  | "passage_review_unavailable"
  | "image_capture_failure"
  | "provider_failure"
  | "provider_rate_limited"
  | "provider_access_denied"
  | "provider_no_route"
  | "invalid_reviewer_response"
  | "scientific_contradiction"
  | "budget_exhausted"
  | "repair_exhausted"
  | "timeout"
  | "invalid_candidate"
  | "uncertain_review";
export class VisualFailure extends Error {
  constructor(readonly reason: VisualReason) {
    super(reason);
  }
}
export function failureReason(error: unknown, fallback: VisualReason): VisualReason {
  if (error instanceof VisualFailure) return error.reason;
  if (error && typeof error === "object" && "name" in error && error.name === "TimeoutError")
    return "timeout";
  return fallback;
}
