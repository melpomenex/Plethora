import { normalizeLearningItem } from "./normalizeLearningItem";
import { invokeCommand } from "../lib/tauri";
import type { LearningItemInteractionMetadata } from "../types/learningItemInteractions";
import type { CardSourceReference } from "../types/cardSourceReference";

export interface LearningItem {
  id: string;
  extract_id?: string;
  document_id?: string;
  // ImageOcclusion is retained for legacy imported records and repair routing.
  item_type: "Flashcard" | "Cloze" | "Qa" | "Basic" | "ImageOcclusion";
  question: string;
  answer?: string;
  cloze_text?: string;
  cloze_ranges?: [number, number][];
  difficulty: number;
  interval: number;
  ease_factor: number;
  due_date: string;
  date_created: string;
  date_modified: string;
  last_review_date?: string;
  review_count: number;
  lapses: number;
  state: "New" | "Learning" | "Review" | "Relearning";
  is_suspended: boolean;
  priority_slider?: number;
  priority_score?: number;
  priority_explicitly_set?: boolean;
  tags: string[];
  image_asset_ids?: string[];
  interaction_metadata?: LearningItemInteractionMetadata;
  memory_state?: {
    stability: number;
    difficulty: number;
  };
  algorithm_type?: string;
  algorithm_state?: string;
  /** Serialized `CardSourceReference` JSON — provenance for extract-less cards. */
  source_reference?: string | null;
  /** Retry-safe acceptance identity recorded at creation (agent proposals). */
  acceptance_id?: string | null;
  proposal_id?: string | null;
}

export interface CreateLearningItemInput {
  source_revision?: string;
  extract_revision?: string;
  item_type: string;
  question: string;
  answer?: string;
  cloze_text?: string;
  extract_id?: string;
  document_id?: string;
  prerequisite_item_ids?: string[];
  tags?: string[];
  image_asset_ids?: string[];
  interaction_metadata?: LearningItemInteractionMetadata;
  /** Serialized via `serializeCardSourceReference`; ignored when `extract_id` is set. */
  source_reference?: string;
  allow_duplicate?: boolean;
  /**
   * Retry-safe acceptance identity (agent learning proposals). The backend
   * enforces uniqueness on (acceptance_id, proposal_id) and returns the
   * originally created row when the same keys are submitted again.
   */
  acceptance_id?: string;
  proposal_id?: string;
}

export type { CardSourceReference };

export interface DuplicateCandidate {
  id: string;
  question: string;
  similarity: number;
}

export interface CardVersionEntry {
  version_id: string;
  item_id: string;
  timestamp: string;
  reason?: string;
  question: string;
  answer?: string;
  cloze_text?: string;
  cloze_ranges?: [number, number][];
  tags?: string[];
}

/**
 * Get learning items that are due for review
 */
export async function getDueItems(collectionId?: string): Promise<LearningItem[]> {
  return await invokeCommand<LearningItem[]>("get_due_items", collectionId ? { collectionId } : undefined);
}

/**
 * Get all learning items for a document
 */
export async function getLearningItems(documentId: string): Promise<LearningItem[]> {
  return await invokeCommand<LearningItem[]>("get_learning_items", { documentId });
}

/**
 * Get a single learning item by ID
 */
export async function getLearningItem(itemId: string): Promise<LearningItem | null> {
  return await invokeCommand<LearningItem | null>("get_learning_item", { itemId });
}

/**
 * Set a learning item's user-set priority on the 0-100 scale.
 * The slider is the authoritative 0-100 importance rank; the backend derives
 * the score. This is independent of FSRS urgency, which still drives *when*
 * the card is scheduled.
 */
export async function updateLearningItemPriority(
  itemId: string,
  slider: number,
): Promise<LearningItem> {
  return await invokeCommand<LearningItem>("update_learning_item_priority", {
    id: itemId,
    slider,
  });
}

/**
 * Get all learning items for an extract
 */
export async function getLearningItemsByExtract(extractId: string): Promise<LearningItem[]> {
  return await invokeCommand<LearningItem[]>("get_learning_items_by_extract", { extractId });
}

export async function getAllLearningItems(): Promise<LearningItem[]> {
  return await invokeCommand<LearningItem[]>("get_all_learning_items");
}

/**
 * Server-side-filtered id list for learning items modified after an HLC.
 *
 * Prefer this over `getAllLearningItems` + client-side filter: it runs the
 * `updated_at > ?` predicate against the `idx_learning_items_updated_at` index
 * in SQLite and returns only ids, so none of the heavy card text (question /
 * answer / cloze / tags / metadata) is pulled into the WebView heap. Re-fetch
 * full rows for the (typically small) survivor set via `getLearningItem`.
 */
export async function getLearningItemIdsModifiedSince(sinceHlc: string): Promise<string[]> {
  return await invokeCommand<string[]>("get_learning_item_ids_modified_since", {
    sinceHlc,
  });
}

/**
 * The scheduling-field projection of a learning item — everything the queue
 * auto-postpone engine reads, and nothing else (no card body / tags / assets).
 */
export interface PostponeLearningItem {
  id: string;
  interval: number;
  difficulty: number;
  ease_factor: number;
  review_count: number;
  lapses: number;
  last_review_date?: string | null;
  memory_state_stability?: number | null;
  memory_state_difficulty?: number | null;
}

/**
 * Fetch only the scheduling fields for the given ids. Used by the bulk postpone
 * path so the full card text never enters the heap. Ids not present locally
 * (e.g. deleted) are simply omitted from the result.
 */
export async function getLearningItemsForPostpone(
  ids: string[],
): Promise<PostponeLearningItem[]> {
  return await invokeCommand<PostponeLearningItem[]>("get_learning_items_for_postpone", {
    ids,
  });
}

/**
 * Create a new learning item
 */
export async function createLearningItem(input: CreateLearningItemInput): Promise<LearningItem> {
  const item = await invokeCommand<LearningItem>("create_learning_item", {
    itemType: input.item_type,
    question: input.question,
    answer: input.answer,
    clozeText: input.cloze_text,
    extractId: input.extract_id,
    documentId: input.document_id,
    prerequisiteItemIds: input.prerequisite_item_ids,
    tags: input.tags,
    imageAssetIds: input.image_asset_ids,
    interactionMetadata: input.interaction_metadata,
    sourceReference: input.source_reference,
    sourceRevision: input.source_revision,
    extractRevision: input.extract_revision,
    allowDuplicate: input.allow_duplicate,
    acceptanceId: input.acceptance_id,
    proposalId: input.proposal_id,
  });
  try {
    const [{ emitLearningEvent }, { useLearningSessionStore }] = await Promise.all([
      import("../lib/learning-events/learningEventBus"),
      import("../stores/learningSessionStore"),
    ]);
    emitLearningEvent({
      idempotencyKey: `card_created:${item.id}`,
      eventType: "card_created",
      surface: "review",
      sessionId: useLearningSessionStore.getState().activeSession?.id ?? null,
      entityKind: "learning_item",
      entityId: item.id,
      documentId: item.document_id ?? null,
      payload: { origin: input.proposal_id ? "ai_generated" : "user" },
    });
  } catch {
    // ignore non-critical event emission errors
  }
  return item;
}

/**
 * Create several cards in one transactional write: either every card is
 * persisted or none are, and the whole-session result is returned. Used by the
 * Image Occlusion Composer, where one authoring session can produce many cards.
 *
 * Semantic duplicate detection is intentionally skipped on this path — the
 * composer deliberately creates near-identical cards (same question, one
 * hidden region each), which the single-item path would reject. Callers that
 * need duplicate checks must use `createLearningItem` per card.
 */
export async function createLearningItemsBatch(
  inputs: CreateLearningItemInput[],
): Promise<LearningItem[]> {
  const items = await invokeCommand<LearningItem[]>("create_learning_items_batch", {
    items: inputs.map((input) => ({
      item_type: input.item_type,
      question: input.question,
      answer: input.answer,
      cloze_text: input.cloze_text,
      extract_id: input.extract_id,
      document_id: input.document_id,
      tags: input.tags,
      image_asset_ids: input.image_asset_ids,
      interaction_metadata: input.interaction_metadata,
      source_reference: input.source_reference,
      acceptance_id: input.acceptance_id,
      proposal_id: input.proposal_id,
    })),
  });
  return items;
}

/**
 * Bounded, server-filtered card read for the learning agent (task 1.3).
 *
 * Never materializes the whole library: the SQL applies the optional text and
 * document filters and a hard LIMIT. Used by the frozen agent environment for
 * duplicate checks / existing-card lookups.
 */
export async function searchLearningItemsBounded(options: {
  query?: string;
  documentIds?: string[];
  limit?: number;
} = {}): Promise<LearningItem[]> {
  return await invokeCommand<LearningItem[]>("search_learning_items_bounded", {
    query: options.query,
    documentIds: options.documentIds,
    limit: options.limit ?? 20,
  });
}

/** Bounded due-item read for agent "what should I review" answers. */
export async function getDueLearningItemsBounded(limit = 20): Promise<LearningItem[]> {
  return await invokeCommand<LearningItem[]>("get_due_learning_items_bounded", { limit });
}

/**
 * Reconcile an ambiguous acceptance transport failure: returns every card
 * already committed under this acceptance id, without creating anything.
 */
export async function getLearningItemsByAcceptanceKey(acceptanceId: string): Promise<LearningItem[]> {
  const records = await invokeCommand<unknown[]>("get_learning_items_by_acceptance_key", { acceptanceId });
  if (!Array.isArray(records)) throw new Error("Saved card receipts are unavailable. Retry after reopening the library.");
  return records.map((record) => {
    const normalized = normalizeLearningItem(record);
    if (!normalized) throw new Error("A saved card receipt could not be read. Reopen the library before retrying.");
    return normalized;
  });
}

export async function checkSemanticDuplicateCandidates(
  question: string,
  limit: number = 5
): Promise<DuplicateCandidate[]> {
  return await invokeCommand<DuplicateCandidate[]>("check_semantic_duplicate_candidates", {
    question,
    limit,
  });
}

/**
 * Generate learning items from an extract.
 *
 * Desktop: the Rust backend creates cards with a heuristic generator.
 * Browser/PWA: the browser-backend handler drives the configured LLM (the same
 * chat path the Studio uses) to create and persist the cards. Both paths
 * return the already-saved items.
 */
export async function generateLearningItemsFromExtract(extractId: string): Promise<LearningItem[]> {
  const items = await invokeCommand<LearningItem[]>("generate_learning_items_from_extract", {
    extractId,
  });
  return items;
}

export interface UpdateLearningItemContentInput {
  itemId: string;
  question: string;
  answer?: string;
  reason?: string;
  clozeText?: string;
  clozeRanges?: [number, number][];
  tags?: string[];
}

export async function updateLearningItemContentWithVersion(
  itemIdOrInput: string | UpdateLearningItemContentInput,
  question?: string,
  answer?: string,
  reason?: string,
  clozeText?: string,
  clozeRanges?: [number, number][],
  tags?: string[]
): Promise<LearningItem> {
  const payload: UpdateLearningItemContentInput =
    typeof itemIdOrInput === "object"
      ? itemIdOrInput
      : {
          itemId: itemIdOrInput,
          question: question ?? "",
          answer,
          reason,
          clozeText,
          clozeRanges,
          tags,
        };

  const item = await invokeCommand<LearningItem>("update_learning_item_content_with_version", {
    itemId: payload.itemId,
    question: payload.question,
    answer: payload.answer,
    reason: payload.reason,
    clozeText: payload.clozeText,
    clozeRanges: payload.clozeRanges,
    tags: payload.tags,
  });
  return item;
}

export async function getLearningItemVersions(itemId: string): Promise<CardVersionEntry[]> {
  return await invokeCommand<CardVersionEntry[]>("get_learning_item_versions", { itemId });
}

export async function updateLearningItemTags(
  itemId: string,
  tags: string[],
  interactionMetadata?: LearningItemInteractionMetadata,
): Promise<LearningItem> {
  const item = await invokeCommand<LearningItem>("update_learning_item_tags", {
    itemId,
    tags,
    interactionMetadata,
  });
  return item;
}

export async function revertLearningItemVersion(itemId: string, versionId: string): Promise<LearningItem> {
  const item = await invokeCommand<LearningItem>("revert_learning_item_version", {
    itemId,
    versionId,
  });
  return item;
}

export async function exportMnemosyne(outputPath?: string): Promise<string> {
  return await invokeCommand<string>("export_mnemosyne", { outputPath });
}

export async function setLearningItemPrerequisites(itemId: string, prerequisiteItemIds: string[]): Promise<void> {
  await invokeCommand("set_learning_item_prerequisites", { itemId, prerequisiteItemIds });
}

export async function getLearningItemPrerequisites(itemId: string): Promise<string[]> {
  return await invokeCommand<string[]>("get_learning_item_prerequisites", { itemId });
}

export async function getDailyNoteLinks(date?: string): Promise<Array<Record<string, unknown>>> {
  return await invokeCommand<Array<Record<string, unknown>>>("get_daily_note_links", { date });
}

/**
 * Export a deck as an .apkg file for Anki re-import.
 * @param deckName The deck tag/name to filter cards by
 * @param outputPath The file path to save the .apkg
 * @param cardIds Optional explicit card membership resolved on the frontend
 *   (via `matchesDeck`); when provided, the backend exports exactly these
 *   cards instead of falling back to tag matching.
 */
export async function exportDeckAsApkg(
  deckName: string,
  outputPath: string,
  cardIds?: string[],
): Promise<string> {
  return await invokeCommand<string>("export_deck_as_apkg", { deckName, outputPath, cardIds });
}

export async function exportDeckAsCsv(deckName: string, outputPath: string): Promise<string> {
  return await invokeCommand<string>("export_deck_as_csv", { deckName, outputPath });
}

export async function exportAllDecksAsApkg(outputPath: string): Promise<string> {
  return await invokeCommand<string>("export_all_decks_as_apkg", { outputPath });
}

/**
 * Get the item type display name
 */
export function getItemTypeName(itemType: LearningItem["item_type"]): string {
  switch (itemType) {
    case "Flashcard":
      return "Flashcard";
    case "Cloze":
      return "Cloze Deletion";
    case "Qa":
      return "Q&A";
    case "Basic":
      return "Basic";
    default:
      return "Unknown";
  }
}

/**
 * Get the item state display name
 */
export function getItemStateName(state: LearningItem["state"]): string {
  switch (state) {
    case "New":
      return "New";
    case "Learning":
      return "Learning";
    case "Review":
      return "Review";
    case "Relearning":
      return "Relearning";
    default:
      return "Unknown";
  }
}
