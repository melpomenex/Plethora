import { invokeCommand, isTauri } from "../tauri";
import type { Calendar } from "./calendar";
import type { LegacyMigrationReport } from "./legacySource";
import type { Action, Key, Phase, State } from "./model";
import type { OfferPreviewDetails } from "./offerPreview";
import type { Command, ReaderContext, UndoableReadingReceipt } from "./storage";

import { READING_LIBRARY_CHANGED } from "./events";

export interface CommittedReadingResult {
  key: Key;
  before: State;
  after: State;
}

export interface ReadingForegroundProposal {
  owner: string;
  scope: string;
  run: string;
  request: string;
  document: string;
  generation: string;
  contentRevision: string;
  projectionRevision: string;
  intentHeads: Key[];
  phase: Phase;
  members: string[];
  failed: string[];
  repairs: string[];
}

export interface ReadingForegroundReceipt {
  ticket: Key;
  consumed: Key | null;
  nextPhase: Phase;
}

export async function getReadingStopContext(documentId: string): Promise<ReaderContext | null> {
  return invokeCommand<ReaderContext | null>("get_reading_stop_context", { documentId });
}

export async function submitReadingStopCommand(
  input: Command
): Promise<CommittedReadingResult> {
  const receipt = await invokeCommand<CommittedReadingResult>("submit_reading_stop", { input });
  // The browser backend already broadcasts via its local storage transaction.
  // Native reader tabs share a window with Schedule, even while it is hidden.
  if (isTauri() && typeof window !== "undefined") {
    window.dispatchEvent(new Event(READING_LIBRARY_CHANGED));
  }
  return receipt;
}

export async function previewReadingOffers(params: {
  scope: string;
  run?: string | null;
  members: string[];
  seen: string[];
  failed: string[];
  now: number;
  limit: number;
}): Promise<OfferPreviewDetails | null> {
  return invokeCommand<OfferPreviewDetails | null>("preview_reading_offers", {
    scope: params.scope,
    run: params.run ?? null,
    members: params.members,
    seen: params.seen,
    failed: params.failed,
    now: params.now,
    limit: params.limit,
  });
}

export async function commitReadingForegroundActivation(params: {
  proposal: ReadingForegroundProposal;
  now: number;
  readable: boolean;
}): Promise<ReadingForegroundReceipt> {
  return invokeCommand<ReadingForegroundReceipt>("commit_reading_foreground_activation", params);
}

export async function listRecentReadingReceipts(limit = 10): Promise<UndoableReadingReceipt[]> {
  return invokeCommand<UndoableReadingReceipt[]>("list_recent_reading_receipts", { limit });
}

export async function clearReadingRun(params: {
  owner: string;
  scope: string;
  run: string;
}): Promise<void> {
  return invokeCommand<void>("clear_reading_run", params);
}

export function previewReadingMigration(calendar: Calendar): Promise<LegacyMigrationReport> {
  return invokeCommand("preview_reading_migration", { now: calendar.now, zone: calendar.zone });
}

export type AssistantProposal =
  | { kind: "legacy_document_grade"; documentId: string; rating: number }
  | { kind: "rate_card" | "rate_extract"; id: string; rating: 1 | 2 | 3 | 4 }
  | { kind: "reading_continuation"; documentId: string; action: Action };

export function validateAssistantReadingProposal(
  proposal: AssistantProposal
): { allowed: true } | { allowed: false; reason: string } {
  if (proposal.kind === "legacy_document_grade") {
    return {
      allowed: false,
      reason: "Whole-document ratings are retired; propose a typed reading continuation action instead.",
    };
  }
  return { allowed: true };
}
