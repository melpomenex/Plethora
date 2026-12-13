import { describe, it, expect } from "vitest";
import { evaluateStoreReadiness } from "../storeReleaseReadiness";

describe("store release evidence boundary", () => {
  it.each(["ios", "android"] as const)("cannot infer %s compliance from settings", platform => {
    const report = evaluateStoreReadiness(platform, "store");
    expect(report.status).toBe("UNVERIFIED");
    for (const claim of ["isStoreCompliant", "selfUpdaterDisabled", "inAppAccountDeletionSupported", "dataSafetyAnswers"]) {
      expect(report).not.toHaveProperty(claim);
    }
  });
  it("rejects incompatible store requests", () => {
    expect(evaluateStoreReadiness("web", "store").status).toBe("FAIL");
    expect(evaluateStoreReadiness("desktop", "store").status).toBe("FAIL");
  });
  it("excludes independent APK and desktop builds from mobile store decisions", () => {
    expect(evaluateStoreReadiness("desktop", "sideload").status).toBe("NOT_APPLICABLE");
    expect(evaluateStoreReadiness("android", "sideload").status).toBe("NOT_APPLICABLE");
  });
});
