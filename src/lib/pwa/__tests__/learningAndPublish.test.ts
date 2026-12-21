import { describe, it, expect } from "vitest";
import {
  ScopedLexicalIndex,
  StudyPlanLifecycleManager,
  admitAiEgress,
} from "../studyLifecycle";
import {
  PublicSnapshotRegistry,
  serializePublicSnapshot,
} from "../publicSnapshots";

describe("10 enable-pwa-learning & 11 publish-pwa-lessons", () => {
  it("10 F46 & F49: rejects cycle in study plan draft without mutating published version, and grades exam once", () => {
    const mgr = new StudyPlanLifecycleManager();
    mgr.createPlan("plan-1", [
      { id: "n1", title: "Basics", dependsOn: [] },
      { id: "n2", title: "Advanced", dependsOn: ["n1"] },
    ]);
    const v1 = mgr.publishPlan("plan-1", 1000);
    expect(v1.version).toBe(1);

    expect(() =>
      mgr.saveDraft("plan-1", 1, [
        { id: "n1", title: "Basics", dependsOn: ["n2"] },
        { id: "n2", title: "Advanced", dependsOn: ["n1"] },
      ])
    ).toThrow("pwa.learning.study_plan_cycle_detected");
    expect(mgr.getPlan("plan-1")?.publishedVersion?.version).toBe(1);

    mgr.startOrResumeExamAttempt("att-1", 1);
    mgr.submitExamAnswer("att-1", "q1", "42");
    const score1 = mgr.gradeExamAttemptOnce("att-1", () => 100);
    const score2 = mgr.gradeExamAttemptOnce("att-1", () => 0);
    expect(score1).toBe(100);
    expect(score2).toBe(100);
  });

  it("10 F38 & disruption: excludes private documents from lexical index and AI egress", () => {
    const index = new ScopedLexicalIndex();
    index.indexDocument("owner-a", "doc-public", "Photosynthesis uses light", false);
    index.indexDocument("owner-a", "doc-secret", "Excluded photosynthesis secret", true);

    const hits = index.search("owner-a", "photosynthesis");
    expect(hits.map((h) => h.docId)).toEqual(["doc-public"]);

    expect(
      admitAiEgress({
        task: "qa",
        provider: "openai",
        model: "gpt-4o-mini",
        sourceExcluded: true,
        hasConsent: true,
        isOnline: true,
      })
    ).toEqual({ admitted: false, code: "source_excluded" });
  });

  it("11 F54: strips/rejects private fields, enforces rights, revokes unlisted token, and keeps local copy independent", async () => {
    expect(() =>
      serializePublicSnapshot(
        { kind: "lesson", title: "Private", blocks: [], assets: [], assistantHistory: ["secret"] },
        true
      )
    ).toThrow("pwa.publish.forbidden_private_field");

    expect(() =>
      serializePublicSnapshot({ kind: "lesson", title: "No Rights", blocks: [], assets: [] }, false)
    ).toThrow("pwa.publish.rights_confirmation_required");

    const snapshot = serializePublicSnapshot(
      {
        kind: "lesson",
        title: "Public Pendulum Lesson",
        license: "CC-BY-4.0",
        blocks: [{ id: "orig-1", type: "prompt", text: "What determines period?<script>alert(1)</script>" }],
        assets: [],
        version: 1,
      },
      true
    );
    expect(snapshot.blocks[0].id).toBe("pub-blk-1");
    expect(snapshot.blocks[0].text).not.toContain("<script");

    const reg = new PublicSnapshotRegistry();
    const { token } = await reg.publish("owner-a", snapshot);
    expect((await reg.getPublic(token))?.title).toBe("Public Pendulum Lesson");

    // Cross-owner patch denied
    await expect(reg.patchVersion(token, "owner-b", snapshot)).rejects.toMatchObject({
      code: "denied",
    });

    // Copy to guest local profile
    const copy = reg.copyToLocalProfile("guest-1", snapshot);
    expect(copy.copied).toBe(true);
    expect(copy.blocks[0].id).toBe("local-blk-1");

    // Revoke immediately invalidates fresh views while local copy remains
    expect(await reg.revoke(token, "owner-a")).toBe(true);
    expect(await reg.getPublic(token)).toBeNull();
    expect(copy.blocks.length).toBe(1);
  });
});
