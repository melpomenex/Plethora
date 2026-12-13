import type { Repair, Seed } from "./migration";

export interface MigrationAudit {
  totalRows: number;
  eligibleIds: string[];
  preservedDateCount: number;
  repairCounts: Record<Repair, number>;
  repairRows: Array<{
    id: string;
    rawDate: string | null;
    reason: Repair;
  }>;
  unexplainedReleases: string[];
  checksumDigest: string;
  seedDigest: string;
}

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function auditStagedMigration(
  seeds: readonly Seed[],
  rawSnapshots: ReadonlyMap<string, string> | Record<string, string>,
  beforeEligibleIds: ReadonlySet<string>
): MigrationAudit {
  const repairCounts: Record<Repair, number> = {
    unknownLifecycle: 0,
    missingDateAfterScheduling: 0,
    malformedDate: 0,
    zoneDataRequired: 0,
  };
  const eligibleIds: string[] = [];
  const repairRows: MigrationAudit["repairRows"] = [];
  const unexplainedReleases: string[] = [];
  let preservedDateCount = 0;

  const checksumParts: string[] = [];
  const seedParts: string[] = [];

  for (const seed of seeds) {
    const raw =
      rawSnapshots instanceof Map
        ? (rawSnapshots.get(seed.id) ?? "")
        : (rawSnapshots[seed.id] ?? "");
    checksumParts.push(`${seed.id}:${fnv1aHex(raw)}`);
    seedParts.push(
      JSON.stringify([
        seed.id,
        seed.ticket,
        seed.state.intent.gate?.at ?? null,
        seed.state.priority,
        seed.repair,
        seed.eligible,
      ])
    );
    if (seed.state.intent.gate !== null) preservedDateCount += 1;
    if (seed.repair) {
      repairCounts[seed.repair] += 1;
      repairRows.push({
        id: seed.id,
        rawDate: seed.rawDate,
        reason: seed.repair,
      });
    }
    if (seed.eligible) {
      eligibleIds.push(seed.id);
      if (!beforeEligibleIds.has(seed.id)) {
        unexplainedReleases.push(seed.id);
      }
    }
  }

  return {
    totalRows: seeds.length,
    eligibleIds,
    preservedDateCount,
    repairCounts,
    repairRows,
    unexplainedReleases,
    checksumDigest: fnv1aHex(checksumParts.join("|")),
    seedDigest: fnv1aHex(seedParts.join("|")),
  };
}

export function compareMigrationRuns(
  runA: MigrationAudit,
  runB: MigrationAudit
): { matches: boolean; differences: string[] } {
  const differences: string[] = [];
  if (runA.totalRows !== runB.totalRows) differences.push("totalRows");
  if (JSON.stringify(runA.eligibleIds) !== JSON.stringify(runB.eligibleIds)) {
    differences.push("eligibleIds");
  }
  if (JSON.stringify(runA.repairCounts) !== JSON.stringify(runB.repairCounts)) {
    differences.push("repairCounts");
  }
  if (runA.checksumDigest !== runB.checksumDigest) differences.push("checksumDigest");
  if (runA.seedDigest !== runB.seedDigest) differences.push("seedDigest");
  return { matches: differences.length === 0, differences };
}
