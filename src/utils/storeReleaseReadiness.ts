/**
 * The frontend can describe the intended channel, but has no access to the
 * signed bytes, build provenance or release-owner evidence. Only the offline
 * qualification CLI can make a release decision.
 */
export type StoreReadinessStatus =
  | "PASS"
  | "FAIL"
  | "UNVERIFIED"
  | "NOT_APPLICABLE"
  | "MANUAL_REVIEW_REQUIRED";

export function evaluateStoreReadiness(
  platform: "ios" | "android" | "desktop" | "web",
  buildTarget: "store" | "sideload" | "development",
): { platform: typeof platform; status: StoreReadinessStatus; reason: string } {
  if (buildTarget !== "store") {
    return { platform, status: "NOT_APPLICABLE", reason: "Non-store build" };
  }
  if (platform !== "android" && platform !== "ios") {
    return { platform, status: "FAIL", reason: "Unsupported mobile store target" };
  }
  return {
    platform,
    status: "UNVERIFIED",
    reason: "Inspect this signed artifact with scripts/store-qualification.py.",
  };
}
