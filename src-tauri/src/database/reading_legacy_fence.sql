-- Fence stale document scheduling updates immediately at the SQLite boundary.
-- Unactivated libraries and independent cards/extracts are unaffected.
CREATE TRIGGER reading_v2_reject_legacy_document_update
BEFORE UPDATE OF next_reading_date, date_last_reviewed, first_reviewed_at, stability, difficulty,
    reps, consecutive_count, interval_modifier, priority_rating, priority_slider,
    priority_explicitly_set, priority_score, is_archived, is_dismissed
ON documents
WHEN (
    OLD.next_reading_date IS NOT NEW.next_reading_date OR
    OLD.date_last_reviewed IS NOT NEW.date_last_reviewed OR
    OLD.first_reviewed_at IS NOT NEW.first_reviewed_at OR
    OLD.stability IS NOT NEW.stability OR OLD.difficulty IS NOT NEW.difficulty OR
    OLD.reps IS NOT NEW.reps OR OLD.consecutive_count IS NOT NEW.consecutive_count OR
    OLD.interval_modifier IS NOT NEW.interval_modifier OR
    OLD.priority_rating IS NOT NEW.priority_rating OR OLD.priority_slider IS NOT NEW.priority_slider OR
    OLD.priority_explicitly_set IS NOT NEW.priority_explicitly_set OR OLD.priority_score IS NOT NEW.priority_score OR
    OLD.is_archived IS NOT NEW.is_archived OR OLD.is_dismissed IS NOT NEW.is_dismissed
)
AND EXISTS (
    SELECT 1 FROM reading_projection p JOIN reading_owners o ON o.owner = p.owner
    WHERE p.document = OLD.id AND p.deleted = 0 AND o.epoch = 2
)
BEGIN
    SELECT RAISE(ABORT, 'Legacy scheduling is blocked for this document; use the reading-continuation command');
END;
