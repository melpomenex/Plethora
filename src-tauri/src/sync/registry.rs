use super::types::{EntityType, MergeStrategy, SyncOperation};

/// Metadata for a whitelisted syncable entity family.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct EntitySpec {
    pub entity_type: EntityType,
    pub merge_strategy: MergeStrategy,
}

pub fn entity_spec(entity_type: EntityType) -> Option<EntitySpec> {
    Some(match entity_type {
        EntityType::LearningItem => EntitySpec {
            entity_type,
            merge_strategy: MergeStrategy::FieldLww,
        },
        EntityType::ReviewResult | EntityType::LearningEvent | EntityType::ReadingContinuationV2 => {
            EntitySpec {
                entity_type,
                merge_strategy: MergeStrategy::AppendOnly,
            }
        }
        EntityType::Document
        | EntityType::Extract
        | EntityType::Setting
        | EntityType::ImageAsset => EntitySpec {
            entity_type,
            merge_strategy: MergeStrategy::FieldLww,
        },
        EntityType::Collection | EntityType::Tag => EntitySpec {
            entity_type,
            merge_strategy: MergeStrategy::SetLike,
        },
        EntityType::Tombstone => EntitySpec {
            entity_type,
            merge_strategy: MergeStrategy::FieldLww,
        },
    })
}

pub fn is_syncable(entity_type: EntityType) -> bool {
    entity_spec(entity_type).is_some()
}

/// The operation used when (re)staging an existing local entity during
/// bootstrap. Append-only histories must be journaled as appends — `Update`
/// is rejected by `operation_allowed` and would abort the whole bootstrap
/// scan.
pub fn staging_operation(entity_type: EntityType) -> Option<SyncOperation> {
    match entity_spec(entity_type)?.merge_strategy {
        MergeStrategy::AppendOnly => Some(SyncOperation::AppendEvent),
        MergeStrategy::FieldLww | MergeStrategy::SetLike => Some(SyncOperation::Update),
    }
}

pub fn operation_allowed(entity_type: EntityType, operation: SyncOperation) -> bool {
    if entity_type == EntityType::ReadingContinuationV2 {
        return matches!(operation, SyncOperation::AppendEvent);
    }
    match entity_spec(entity_type) {
        Some(spec) => match spec.merge_strategy {
            MergeStrategy::AppendOnly => matches!(
                operation,
                SyncOperation::AppendEvent | SyncOperation::Create
            ),
            MergeStrategy::FieldLww => matches!(
                operation,
                SyncOperation::Create | SyncOperation::Update | SyncOperation::Delete
            ),
            MergeStrategy::SetLike => matches!(
                operation,
                SyncOperation::Create | SyncOperation::Update | SyncOperation::Delete
            ),
        },
        None => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reading_continuation_v2_only_allows_append_event() {
        assert!(is_syncable(EntityType::ReadingContinuationV2));
        assert!(operation_allowed(
            EntityType::ReadingContinuationV2,
            SyncOperation::AppendEvent
        ));
        assert!(!operation_allowed(
            EntityType::ReadingContinuationV2,
            SyncOperation::Create
        ));
        assert!(!operation_allowed(
            EntityType::ReadingContinuationV2,
            SyncOperation::Update
        ));
        assert!(!operation_allowed(
            EntityType::ReadingContinuationV2,
            SyncOperation::Delete
        ));
    }
}
