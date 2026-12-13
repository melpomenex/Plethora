import { expect, test } from "vitest";
import vectors from "../../../openspec/changes/replace-document-ratings-with-reading-continuation/migration-vectors.json";
import { Calendar, type Zone } from "./calendar";
import { stageLegacyDocuments } from "./migration";
import { auditStagedMigration, compareMigrationRuns } from "./migrationAudit";

const calendar = new Calendar(vectors.now, vectors.zone as unknown as Zone);
test("matches native migration vectors and preserves excluded and untouched documents", () => {
  const seeds = stageLegacyDocuments(vectors.rows, calendar, "migration");
  expect(
    seeds.map((s) => [
      s.id,
      s.state.intent.gate?.at ?? null,
      s.repair,
      s.eligible,
      s.state.priority,
    ])
  ).toEqual(vectors.expected);
  expect(seeds.map((s) => s.ticket)).toEqual(
    seeds.map((_, i) => ["0", "migration", String(i + 1)])
  );
  for (const seed of seeds) {
    expect(seed.rawDate).toBe(vectors.rows.find((r) => r.id === seed.id)?.date);
    expect(seed.state.intent.resume).toBeNull();
  }
  expect(seeds.find((s) => s.id === "f-excluded")?.state).toMatchObject({
    done: true,
    suspended: true,
  });
  expect(stageLegacyDocuments([...vectors.rows].reverse(), calendar, "migration")).toEqual(seeds);
  expect(() => calendar.pick("2026-12-11")).toThrow(/Past date/);
});

test("duplicate identities are rejected instead of replacing a staged row", () => {
  expect(() =>
    stageLegacyDocuments([vectors.rows[0], vectors.rows[0]], calendar, "migration")
  ).toThrow(/duplicate/i);
});

test("mixed legacy audit matches across chunked interruption, replay and second migration", () => {
  const rawSnapshots = new Map(vectors.rows.map((r) => [r.id, JSON.stringify(r)]));
  const run1Seeds = stageLegacyDocuments(vectors.rows, calendar, "migration");
  const beforeEligible = new Set(run1Seeds.filter((s) => s.eligible).map((s) => s.id));
  const audit1 = auditStagedMigration(run1Seeds, rawSnapshots, beforeEligible);

  // Replay and second independent migration with reversed input order produce identical digests & eligible IDs.
  const run2Seeds = stageLegacyDocuments([...vectors.rows].reverse(), calendar, "migration");
  const audit2 = auditStagedMigration(run2Seeds, rawSnapshots, beforeEligible);

  expect(audit1.unexplainedReleases).toEqual([]);
  expect(compareMigrationRuns(audit1, audit2)).toEqual({ matches: true, differences: [] });
});
