import { DEFAULT_COLLECTION_ID } from "../../types/collection";
import { compareId } from "./model";

export interface ReadingScopeDefinition {
  /** null is all collections, whereas the app's default sentinels select only
   * legacy/unassigned and default rows. */
  collections: readonly string[] | null;
  savedQueueId?: string | null;
  search?: string;
  sourceIds?: readonly string[];
  tags?: readonly string[];
  categories?: readonly string[];
  excludedDocuments?: readonly string[];
  minPriority?: number | null;
  maxPriority?: number | null;
  availability?: "all" | "ready" | "new";
}

const sorted = (values: readonly string[] = []) => [...new Set(values)].sort(compareId);
const collectionId = (id: string) =>
  id === "" || id === "default" || id === DEFAULT_COLLECTION_ID ? "default" : id;
const numeric = (value: number | null | undefined) => {
  if (value == null) return null;
  if (!Number.isFinite(value) || value < 0 || value > 100)
    throw Error("Invalid reading scope priority");
  return value;
};

/**
 * Only immutable membership predicates enter the local scope key. Changing
 * results, pagination, sort, run ID, and current clock cannot buy a new Fair turn.
 * Search lowercasing matches the existing Queue predicate, including its
 * whitespace semantics; exact tag and category filters stay case-sensitive.
 */
export function canonicalReadingScope(scope: ReadingScopeDefinition): string {
  const min = numeric(scope.minPriority);
  const max = numeric(scope.maxPriority);
  if (min !== null && max !== null && min > max) throw Error("Invalid reading scope range");
  return JSON.stringify([
    "reading-scope-v1",
    scope.collections === null ? null : sorted(scope.collections.map(collectionId)),
    scope.savedQueueId || null,
    (scope.search ?? "").toLowerCase(),
    sorted(scope.sourceIds),
    sorted(scope.tags),
    sorted(scope.categories),
    sorted(scope.excludedDocuments),
    min,
    max,
    scope.availability ?? "all",
  ]);
}
