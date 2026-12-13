# Tag editor inventory

Regression coverage lives in `src/lib/tagEditing/__tests__/inventory.test.ts`. Persisted library items use the shared editor. The URL import workflow stores metadata directly and offers no separate tag editing surface.

## Shared editor

- `src/components/common/ItemDetailsPopover.tsx` — Queue/Review Queue detail popover (inline; rss branch read-only)
- `src/components/schedule/ScheduleItemDetails.tsx` — Schedule Agenda + Data grid expanded detail (inline)
- `src/components/documents/DocumentsView.tsx` — Document library rows/cards/inspector + card search results (compact/inline)
- `src/components/extracts/ExtractInbox.tsx` — Extract inbox item (compact)
- `src/components/extracts/ExtractsList.tsx` — Extract list item (compact)
- `src/components/tabs/WebBrowserTab.tsx` — Saved web extract list (compact)
- `src/components/learning/LearningCardsList.tsx` — Learning cards list (compact)
- `src/components/review/ReviewCard.tsx` — Review session card header (compact)
- `src/components/review/CardPreviewPanel.tsx` — Card preview footer (compact)
- `src/components/review/DeckManagerCardRow.tsx` — Deck Manager card row (compact)
- `src/components/review/SemanticGraphPanel.tsx` — Semantic Graph selected-item detail (compact; rss branch read-only)
- `src/routes/queue.tsx` — Legacy queue list item (compact)

## Read-only or separately managed exceptions

- `src/components/media/RSSReader.tsx` — RSS relational tag system
- `src/components/media/TagManagementView.tsx` — RSS relational tag system
- `src/components/media/TagInput.tsx` — RSS relational tag system
- `src/components/import/ImportPreview.tsx` — pre-persistence import preview
- `src/components/import/ImportDialog.tsx` — pre-persistence import preview
- `src/components/import/WebArticleImportDialog.tsx` — pre-persistence import preview
- `src/components/import/AudiobookImportDialog.tsx` — import source metadata (internal tags)
- `src/components/import/TagSuggestions.tsx` — AI-suggested derived tags
- `src/components/extracts/DeleteConfirmDialog.tsx` — destructive confirmation summary
- `src/components/queue/ExportQueueDialog.tsx` — export output
- `src/components/video/VideoExtracts.tsx` — video extract separate table
