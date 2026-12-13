import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ReadingMigrationRepairPanel } from "../ReadingMigrationRepairPanel";
import type { MigrationAudit } from "../../../lib/readingContinuation/migrationAudit";

describe("ReadingMigrationRepairPanel", () => {
  const audit: MigrationAudit = {
    totalRows: 4,
    eligibleIds: ["doc-1", "doc-2"],
    preservedDateCount: 2,
    repairCounts: {
      unknownLifecycle: 1,
      missingDateAfterScheduling: 0,
      malformedDate: 1,
      zoneDataRequired: 0,
    },
    repairRows: [
      { id: "doc-bad-date", rawDate: "2026-02-30", reason: "malformedDate" },
      { id: "doc-unknown", rawDate: null, reason: "unknownLifecycle" },
    ],
    unexplainedReleases: [],
    checksumDigest: "abcd1234",
    seedDigest: "ef567890",
  };

  it("renders summary counts, raw inputs, source access and repair actions", () => {
    const onOpenSource = vi.fn();
    const onRepairRow = vi.fn();
    const onBulkRepairToday = vi.fn();

    render(
      <ReadingMigrationRepairPanel
        audit={audit}
        writeGateEnabled={false}
        today="2026-12-12"
        onOpenSource={onOpenSource}
        onRepairRow={onRepairRow}
        onBulkRepairToday={onBulkRepairToday}
      />
    );

    expect(screen.getByText(/4 documents scanned, 2 ready, 2 dates preserved, 2 need review/)).toBeTruthy();
    expect(screen.getByText(/Reason: malformedDate · Raw date: 2026-02-30/)).toBeTruthy();

    fireEvent.click(screen.getAllByRole("button", { name: "Open source" })[0]);
    expect(onOpenSource).toHaveBeenCalledWith("doc-bad-date");

    fireEvent.click(screen.getAllByRole("button", { name: "Today" })[0]);
    expect(onRepairRow).toHaveBeenCalledWith("doc-bad-date", "2026-12-12");

    fireEvent.click(screen.getByRole("button", { name: /Preview bulk Today \(2\)/ }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm bulk Today" }));
    expect(onBulkRepairToday).toHaveBeenCalledWith(["doc-bad-date", "doc-unknown"]);
  });
});
