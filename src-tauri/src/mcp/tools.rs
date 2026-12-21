use super::types::{ToolCallResult, ToolContent, ToolDefinition};
use crate::commands::review::apply_review;
use crate::database::Repository;
use crate::models::{Document, Extract, FileType, ItemType, LearningItem, VideoExtract};
use crate::youtube::TranscriptSegment;
use chrono::Utc;
use serde_json::json;
use std::collections::HashMap;
use std::collections::HashSet;
use std::sync::Arc;

pub struct MCPToolRegistry {
    tools: HashMap<String, ToolDefinition>,
    repository: Arc<Repository>,
}

impl MCPToolRegistry {
    pub fn new(repository: Arc<Repository>) -> Self {
        let mut registry = Self {
            tools: HashMap::new(),
            repository,
        };
        registry.register_default_tools();
        registry
    }

    /// Resolve an extract-scoped conversation to its actual persisted parent.
    /// The `extract:` value is a UI identity and must never be inserted as a
    /// document foreign key. Explicit extract/document pairs must agree.
    async fn card_source(
        &self,
        args: &serde_json::Value,
    ) -> Result<(Option<String>, Option<String>), String> {
        let raw_document = optional_card_source_id(args, "document_id")?;
        let explicit_extract = optional_card_source_id(args, "extract_id")?;
        let namespaced_extract = raw_document.and_then(|id| id.strip_prefix("extract:"));
        if namespaced_extract.is_some_and(str::is_empty) {
            return Err("Select an available source extract before saving the card.".into());
        }
        if let (Some(a), Some(b)) = (explicit_extract, namespaced_extract) {
            if a != b {
                return Err("The selected source extracts do not match.".into());
            }
        }

        if let Some(extract_id) = explicit_extract.or(namespaced_extract) {
            let extract = self
                .repository
                .get_extract(extract_id)
                .await
                .map_err(|e| format!("Could not read the source extract: {e}"))?
                .ok_or_else(|| {
                    "The source extract is unavailable. Select it again before saving.".to_string()
                })?;
            if let Some(document_id) = raw_document.filter(|_| namespaced_extract.is_none()) {
                if document_id != extract.document_id {
                    return Err(
                        "The selected extract does not belong to the selected document.".into(),
                    );
                }
            }
            self.repository
                .get_document(&extract.document_id)
                .await
                .map_err(|e| format!("Could not read the source document: {e}"))?
                .ok_or_else(|| {
                    "The source document is unavailable. Select it again before saving.".to_string()
                })?;
            return Ok((Some(extract.document_id), Some(extract.id)));
        }

        if let Some(document_id) = raw_document {
            self.repository
                .get_document(document_id)
                .await
                .map_err(|e| format!("Could not read the source document: {e}"))?
                .ok_or_else(|| {
                    "The source document is unavailable. Select it again before saving.".to_string()
                })?;
        }
        Ok((raw_document.map(str::to_string), None))
    }

    fn register_default_tools(&mut self) {
        self.register_tool(ToolDefinition {
            name: "create_document".to_string(),
            description: "Create a new document in Plethora".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "title": {"type": "string", "description": "Document title"},
                    "content": {"type": "string", "description": "Document content"},
                    "file_path": {"type": "string", "description": "File path"},
                    "file_type": {"type": "string", "description": "File type (pdf, epub, md, etc.)"}
                },
                "required": ["title"]
            }),
        });

        self.register_tool(ToolDefinition {
            name: "get_document".to_string(),
            description: "Retrieve details of a specific document".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "document_id": {"type": "string", "description": "Document ID"}
                },
                "required": ["document_id"]
            }),
        });

        self.register_tool(ToolDefinition {
            name: "search_documents".to_string(),
            description: "Search documents by content or metadata".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "Search query"},
                    "limit": {"type": "number", "description": "Maximum results (default: 10)"}
                },
                "required": ["query"]
            }),
        });

        self.register_tool(ToolDefinition {
            name: "update_document".to_string(),
            description: "Update document metadata".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "document_id": {"type": "string"},
                    "title": {"type": "string"},
                    "tags": {"type": "array", "items": {"type": "string"}}
                },
                "required": ["document_id"]
            }),
        });

        self.register_tool(ToolDefinition {
            name: "delete_document".to_string(),
            description: "Delete a document".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "document_id": {"type": "string"}
                },
                "required": ["document_id"]
            }),
        });

        // Learning Items & Cards Tools
        self.register_tool(ToolDefinition {
            name: "create_cloze_card".to_string(),
            description: "Create a cloze deletion flashcard".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "text": {"type": "string", "description": "Text with cloze deletions"},
                    "document_id": {"type": "string", "description": "Associated document ID"},
                    "extract_id": {"type": "string", "description": "Optional source extract ID"},
                    "tags": {"type": "array", "items": {"type": "string"}, "description": "Optional tags"},
                    "source": {
                        "type": "object",
                        "description": "Optional source provenance so the card can navigate back to the originating passage",
                        "properties": {
                            "document_id": {"type": "string"},
                            "excerpt": {"type": "string", "description": "The originating quote (required when source is given)"},
                            "kind": {"type": "string", "description": "pdf | epub | html | markdown | youtube | audio"},
                            "page_number": {"type": "integer"},
                            "scroll_percent": {"type": "number"},
                            "time_seconds": {"type": "number"},
                            "segment_id": {"type": "string"},
                            "section_label": {"type": "string", "description": "e.g. 'Chapter 4 · Memory Systems'"}
                        },
                        "required": ["document_id", "excerpt"]
                    }
                },
                "required": ["text"]
            }),
        });

        self.register_tool(ToolDefinition {
            name: "create_qa_card".to_string(),
            description: "Create a question-answer flashcard".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "question": {"type": "string"},
                    "answer": {"type": "string"},
                    "document_id": {"type": "string"},
                    "extract_id": {"type": "string", "description": "Optional source extract ID"},
                    "tags": {"type": "array", "items": {"type": "string"}, "description": "Optional tags"},
                    "source": {
                        "type": "object",
                        "description": "Optional source provenance so the card can navigate back to the originating passage",
                        "properties": {
                            "document_id": {"type": "string"},
                            "excerpt": {"type": "string", "description": "The originating quote (required when source is given)"},
                            "kind": {"type": "string", "description": "pdf | epub | html | markdown | youtube | audio"},
                            "page_number": {"type": "integer"},
                            "scroll_percent": {"type": "number"},
                            "time_seconds": {"type": "number"},
                            "segment_id": {"type": "string"},
                            "section_label": {"type": "string", "description": "e.g. 'Chapter 4 · Memory Systems'"}
                        },
                        "required": ["document_id", "excerpt"]
                    }
                },
                "required": ["question", "answer"]
            }),
        });

        self.register_tool(ToolDefinition {
            name: "create_extract".to_string(),
            description: "Create an extract or note from content".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "content": {"type": "string", "description": "Extract content"},
                    "document_id": {"type": "string", "description": "Source document ID"},
                    "note": {"type": "string", "description": "Additional notes"},
                    "tags": {"type": "array", "items": {"type": "string"}},
                    "color": {"type": "string", "description": "Highlight color"}
                },
                "required": ["content", "document_id"]
            }),
        });

        self.register_tool(ToolDefinition {
            name: "get_learning_items".to_string(),
            description: "Get learning items for a document".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "document_id": {"type": "string"},
                    "item_type": {"type": "string", "enum": ["flashcard", "cloze", "qa", "basic"]}
                },
                "required": ["document_id"]
            }),
        });

        self.register_tool(ToolDefinition {
            name: "get_document_extracts".to_string(),
            description: "Get all extracts for a document".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "document_id": {"type": "string"}
                },
                "required": ["document_id"]
            }),
        });

        // Review & Learning Tools
        self.register_tool(ToolDefinition {
            name: "get_review_queue".to_string(),
            description: "Get items due for review".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "limit": {"type": "number", "description": "Maximum items to return"}
                }
            }),
        });

        self.register_tool(ToolDefinition {
            name: "submit_review".to_string(),
            description: "Submit a review result for learning items using FSRS".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "item_id": {"type": "string"},
                    "rating": {"type": "number", "minimum": 1, "maximum": 4, "description": "FSRS rating: 1=Again, 2=Hard, 3=Good, 4=Easy"}
                },
                "required": ["item_id", "rating"]
            }),
        });

        self.register_tool(ToolDefinition {
            name: "rate_document".to_string(),
            description: "Rate a legacy unmigrated document (refused once reading continuation is active)".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "document_id": {"type": "string"},
                    "rating": {"type": "number", "minimum": 1, "maximum": 4, "description": "FSRS rating: 1=Again, 2=Hard, 3=Good, 4=Easy"},
                    "time_taken": {"type": "number", "description": "Time spent in seconds (optional)"}
                },
                "required": ["document_id", "rating"]
            }),
        });

        self.register_tool(ToolDefinition {
            name: "reading_continuation_action".to_string(),
            description: "Submit a typed reading continuation action (Continue, Skip, Pick, Priority, Flag, or Undo) for a document".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "command": {"type": "object"}
                },
                "required": ["command"]
            }),
        });

        self.register_tool(ToolDefinition {
            name: "rate_extract".to_string(),
            description: "Rate an extract and schedule its next review using FSRS".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "extract_id": {"type": "string"},
                    "rating": {"type": "number", "minimum": 1, "maximum": 4, "description": "FSRS rating: 1=Again, 2=Hard, 3=Good, 4=Easy"},
                    "time_taken": {"type": "number", "description": "Time spent in seconds (optional)"}
                },
                "required": ["extract_id", "rating"]
            }),
        });

        self.register_tool(ToolDefinition {
            name: "get_statistics".to_string(),
            description: "Get learning statistics".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {}
            }),
        });

        self.register_tool(ToolDefinition {
            name: "add_pdf_selection".to_string(),
            description: "Create notes from PDF text selection".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "document_id": {"type": "string"},
                    "page_number": {"type": "number"},
                    "selection": {"type": "string"}
                },
                "required": ["document_id", "page_number", "selection"]
            }),
        });

        self.register_tool(ToolDefinition {
            name: "batch_create_cards".to_string(),
            description: "Create multiple flashcards at once".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "document_id": {"type": "string", "description": "Optional document ID to associate all cards"},
                    "extract_id": {"type": "string", "description": "Optional source extract ID"},
                    "tags": {"type": "array", "items": {"type": "string"}, "description": "Tags to associate with every created card"},
                    "cards": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "question": {"type": "string"},
                                "answer": {"type": "string"},
                                "type": {"type": "string"},
                                "tags": {"type": "array", "items": {"type": "string"}},
                                "source": {
                                    "type": "object",
                                    "description": "Optional per-card source provenance (document_id + excerpt required)",
                                    "properties": {
                                        "document_id": {"type": "string"},
                                        "excerpt": {"type": "string"},
                                        "kind": {"type": "string"},
                                        "page_number": {"type": "integer"},
                                        "scroll_percent": {"type": "number"},
                                        "time_seconds": {"type": "number"},
                                        "segment_id": {"type": "string"},
                                        "section_label": {"type": "string"}
                                    },
                                    "required": ["document_id", "excerpt"]
                                }
                            }
                        }
                    },
                    "source": {
                        "type": "object",
                        "description": "Optional shared source provenance for every card in the batch",
                        "properties": {
                            "document_id": {"type": "string"},
                            "excerpt": {"type": "string"},
                            "kind": {"type": "string"},
                            "page_number": {"type": "integer"},
                            "scroll_percent": {"type": "number"},
                            "time_seconds": {"type": "number"},
                            "segment_id": {"type": "string"},
                            "section_label": {"type": "string"}
                        },
                        "required": ["document_id", "excerpt"]
                    }
                },
                "required": ["cards"]
            }),
        });

        self.register_tool(ToolDefinition {
            name: "get_queue_documents".to_string(),
            description: "Get next N documents from reading queue".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "count": {"type": "number", "description": "Number of documents to retrieve"}
                },
                "required": ["count"]
            }),
        });

        self.register_tool(ToolDefinition {
            name: "extract_video_snippet".to_string(),
            description: "Extract a snippet from a video by searching its transcript. Creates a VideoExtract that can be added to the review queue for spaced repetition.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "document_id": {"type": "string", "description": "Video document ID (required if url not provided)"},
                    "url": {"type": "string", "description": "YouTube or video URL (optional, used if document_id not provided)"},
                    "description": {"type": "string", "description": "Description of the content to find (e.g., 'discussion of recursion')"},
                    "start_time": {"type": "number", "description": "Start time in seconds (optional, used instead of transcript search)"},
                    "end_time": {"type": "number", "description": "End time in seconds (optional, used instead of transcript search)"},
                    "title": {"type": "string", "description": "Title for the extract (optional, auto-generated if not provided)"},
                    "tags": {"type": "array", "items": {"type": "string"}, "description": "Tags for categorization"},
                    "add_to_queue": {"type": "boolean", "description": "Whether to add to the review queue now (default: true)"},
                    "initial_review_date": {"type": "string", "description": "Optional RFC3339 date for the first review. Omit for immediate eligibility when add_to_queue is true."}
                },
                "required": []
            }),
        });

        self.register_tool(ToolDefinition {
            name: "get_video_extracts".to_string(),
            description: "Get all video extracts for a document".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "document_id": {"type": "string", "description": "Video document ID"}
                },
                "required": ["document_id"]
            }),
        });

        self.register_tool(ToolDefinition {
            name: "get_video_transcript".to_string(),
            description: "Get the transcript for a video document".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "document_id": {"type": "string"}
                },
                "required": ["document_id"]
            }),
        });

        self.register_tool(ToolDefinition {
            name: "create_deck".to_string(),
            description: "Create a new study deck. Decks group flashcards and learning items by tags for organized review.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "name": {"type": "string", "description": "Deck name"},
                    "tags": {"type": "array", "items": {"type": "string"}, "description": "Tags to associate with this deck. Defaults to the deck name if not provided."}
                },
                "required": ["name"]
            }),
        });

        self.register_tool(ToolDefinition {
            name: "list_decks".to_string(),
            description: "List all study decks and their associated tags".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {}
            }),
        });
    }

    pub fn register_tool(&mut self, tool: ToolDefinition) {
        self.tools.insert(tool.name.clone(), tool);
    }

    pub fn get_tools(&self) -> Vec<ToolDefinition> {
        self.tools.values().cloned().collect()
    }

    pub fn get_tool(&self, name: &str) -> Option<&ToolDefinition> {
        self.tools.get(name)
    }

    pub async fn execute_tool(
        &self,
        name: &str,
        arguments: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        let tool = self
            .get_tool(name)
            .ok_or(format!("Tool '{}' not found", name))?;

        match tool.name.as_str() {
            "create_document" => self.execute_create_document(arguments).await,
            "get_document" => self.execute_get_document(arguments).await,
            "search_documents" => self.execute_search_documents(arguments).await,
            "update_document" => self.execute_update_document(arguments).await,
            "delete_document" => self.execute_delete_document(arguments).await,
            "create_cloze_card" => self.execute_create_cloze_card(arguments).await,
            "create_qa_card" => self.execute_create_qa_card(arguments).await,
            "create_extract" => self.execute_create_extract(arguments).await,
            "get_learning_items" => self.execute_get_learning_items(arguments).await,
            "get_document_extracts" => self.execute_get_document_extracts(arguments).await,
            "get_review_queue" => self.execute_get_review_queue(arguments).await,
            "submit_review" => self.execute_submit_review(arguments).await,
            "rate_document" => self.execute_rate_document(arguments).await,
            "reading_continuation_action" => {
                self.execute_reading_continuation_action(arguments).await
            }
            "rate_extract" => self.execute_rate_extract(arguments).await,
            "get_statistics" => self.execute_get_statistics(arguments).await,
            "add_pdf_selection" => self.execute_add_pdf_selection(arguments).await,
            "batch_create_cards" => self.execute_batch_create_cards(arguments).await,
            "get_queue_documents" => self.execute_get_queue_documents(arguments).await,
            "extract_video_snippet" => self.execute_extract_video_snippet(arguments).await,
            "get_video_extracts" => self.execute_get_video_extracts(arguments).await,
            "get_video_transcript" => self.execute_get_video_transcript(arguments).await,
            "create_deck" => self.execute_create_deck(arguments).await,
            "list_decks" => self.execute_list_decks(arguments).await,
            _ => Err(format!("Tool '{}' not implemented", name)),
        }
    }

    // Helper: Parse file type string
    fn parse_file_type(s: &str) -> FileType {
        match s.to_lowercase().as_str() {
            "pdf" => FileType::Pdf,
            "epub" => FileType::Epub,
            "markdown" => FileType::Markdown,
            "html" => FileType::Html,
            _ => FileType::Other,
        }
    }

    // Document operations
    async fn execute_create_document(
        &self,
        args: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        let title = args["title"].as_str().ok_or("title is required")?;
        let content = args["content"].as_str();
        let file_path = args["file_path"].as_str().unwrap_or("");
        let file_type_str = args["file_type"].as_str().unwrap_or("other");
        let file_type = Self::parse_file_type(file_type_str);

        let mut doc = Document::new(title.to_string(), file_path.to_string(), file_type);
        if let Some(content) = content {
            doc.content = Some(content.to_string());
        }

        match self.repository.create_document(&doc).await {
            Ok(created) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": true,
                        "id": created.id,
                        "title": created.title,
                        "message": "Document created successfully"
                    })
                    .to_string(),
                }],
                is_error: Some(false),
            }),
            Err(e) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": e.to_string()
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            }),
        }
    }

    async fn execute_get_document(
        &self,
        args: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        let document_id = args["document_id"]
            .as_str()
            .ok_or("document_id is required")?;

        match self.repository.get_document(document_id).await {
            Ok(Some(doc)) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "id": doc.id,
                        "title": doc.title,
                        "file_type": format!("{:?}", doc.file_type).to_lowercase(),
                        "content": doc.content,
                        "total_pages": doc.total_pages,
                        "tags": doc.tags,
                        "category": doc.category
                    })
                    .to_string(),
                }],
                is_error: Some(false),
            }),
            Ok(None) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": "Document not found"
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            }),
            Err(e) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": e.to_string()
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            }),
        }
    }

    async fn execute_search_documents(
        &self,
        args: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        let query = args["query"].as_str().ok_or("query is required")?;

        match self.repository.list_documents().await {
            Ok(docs) => {
                let filtered: Vec<_> = docs
                    .into_iter()
                    .filter(|d| {
                        d.title.to_lowercase().contains(&query.to_lowercase())
                            || d.content
                                .as_ref()
                                .is_some_and(|c| c.to_lowercase().contains(&query.to_lowercase()))
                    })
                    .take(args["limit"].as_u64().unwrap_or(10) as usize)
                    .collect();

                Ok(ToolCallResult {
                    content: vec![ToolContent {
                        r#type: "text".to_string(),
                        text: json!({
                            "count": filtered.len(),
                            "results": filtered.iter().map(|d| json!({
                                "id": d.id,
                                "title": d.title,
                                "file_type": format!("{:?}", d.file_type).to_lowercase()
                            })).collect::<Vec<_>>()
                        })
                        .to_string(),
                    }],
                    is_error: Some(false),
                })
            }
            Err(e) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": e.to_string()
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            }),
        }
    }

    async fn execute_update_document(
        &self,
        args: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        let document_id = args["document_id"]
            .as_str()
            .ok_or("document_id is required")?;

        // First get the existing document
        let mut doc = match self.repository.get_document(document_id).await {
            Ok(Some(d)) => d,
            Ok(None) => {
                return Ok(ToolCallResult {
                    content: vec![ToolContent {
                        r#type: "text".to_string(),
                        text: json!({
                            "success": false,
                            "error": "Document not found"
                        })
                        .to_string(),
                    }],
                    is_error: Some(true),
                });
            }
            Err(e) => {
                return Ok(ToolCallResult {
                    content: vec![ToolContent {
                        r#type: "text".to_string(),
                        text: json!({
                            "success": false,
                            "error": e.to_string()
                        })
                        .to_string(),
                    }],
                    is_error: Some(true),
                });
            }
        };

        // Apply updates
        if let Some(title) = args["title"].as_str() {
            doc.title = title.to_string();
        }
        if let Some(tags) = args["tags"].as_array() {
            doc.tags = tags
                .iter()
                .filter_map(|t| t.as_str().map(|s| s.to_string()))
                .collect();
        }
        doc.date_modified = Utc::now();

        match self.repository.update_document(document_id, &doc).await {
            Ok(updated) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": true,
                        "id": updated.id,
                        "title": updated.title,
                        "message": "Document updated successfully"
                    })
                    .to_string(),
                }],
                is_error: Some(false),
            }),
            Err(e) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": e.to_string()
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            }),
        }
    }

    async fn execute_delete_document(
        &self,
        args: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        let document_id = args["document_id"]
            .as_str()
            .ok_or("document_id is required")?;

        match self.repository.delete_document(document_id).await {
            Ok(_) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": true,
                        "message": "Document deleted successfully"
                    })
                    .to_string(),
                }],
                is_error: Some(false),
            }),
            Err(e) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": e.to_string()
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            }),
        }
    }

    async fn execute_create_cloze_card(
        &self,
        args: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        let text = args["text"]
            .as_str()
            .filter(|text| !text.trim().is_empty())
            .ok_or("text is required")?;
        let (document_id, extract_id) = self.card_source(&args).await?;
        let source_reference = validated_card_source_reference(&args, document_id.as_deref())?;
        let tags = args["tags"].as_array();
        let image_asset_ids = args["image_asset_ids"].as_array();

        let mut item = LearningItem::new(ItemType::Cloze, text.to_string());
        item.document_id = document_id;
        item.extract_id = extract_id;
        item.acceptance_id = args["acceptance_id"].as_str().map(str::to_string);
        item.proposal_id = args["proposal_id"].as_str().map(str::to_string);
        item.cloze_text = Some(text.to_string());
        if item.extract_id.is_none() {
            item.source_reference = source_reference;
        }
        if let Some(tags) = tags {
            item.tags = tags
                .iter()
                .filter_map(|tag| tag.as_str().map(|value| value.to_string()))
                .collect();
        }
        if let Some(image_asset_ids) = image_asset_ids {
            item.image_asset_ids = image_asset_ids
                .iter()
                .filter_map(|value| value.as_str().map(|s| s.to_string()))
                .collect();
        }

        match self
            .repository
            .create_learning_item_with_source(
                &item,
                Some(
                    &crate::database::learning_item_source::ExpectedLearningSource {
                        document_revision: args["source_revision"].as_str().map(str::to_string),
                        extract_revision: args["extract_revision"].as_str().map(str::to_string),
                    },
                ),
            )
            .await
        {
            Ok(created) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": true,
                        "id": created.id,
                        "document_id": created.document_id,
                        "extract_id": created.extract_id,
                        "type": "cloze",
                        "message": "Cloze card created successfully"
                    })
                    .to_string(),
                }],
                is_error: Some(false),
            }),
            Err(e) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": card_creation_error(&e)
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            }),
        }
    }

    async fn execute_create_qa_card(
        &self,
        args: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        let question = args["question"]
            .as_str()
            .filter(|text| !text.trim().is_empty())
            .ok_or("question is required")?;
        let answer = args["answer"]
            .as_str()
            .filter(|text| !text.trim().is_empty())
            .ok_or("answer is required")?;
        let (document_id, extract_id) = self.card_source(&args).await?;
        let source_reference = validated_card_source_reference(&args, document_id.as_deref())?;
        let tags = args["tags"].as_array();
        let image_asset_ids = args["image_asset_ids"].as_array();

        let mut item = LearningItem::new(ItemType::Qa, question.to_string());
        item.document_id = document_id;
        item.extract_id = extract_id;
        item.acceptance_id = args["acceptance_id"].as_str().map(str::to_string);
        item.proposal_id = args["proposal_id"].as_str().map(str::to_string);
        item.answer = Some(answer.to_string());
        if item.extract_id.is_none() {
            item.source_reference = source_reference;
        }
        if let Some(tags) = tags {
            item.tags = tags
                .iter()
                .filter_map(|tag| tag.as_str().map(|value| value.to_string()))
                .collect();
        }
        if let Some(image_asset_ids) = image_asset_ids {
            item.image_asset_ids = image_asset_ids
                .iter()
                .filter_map(|value| value.as_str().map(|s| s.to_string()))
                .collect();
        }

        match self
            .repository
            .create_learning_item_with_source(
                &item,
                Some(
                    &crate::database::learning_item_source::ExpectedLearningSource {
                        document_revision: args["source_revision"].as_str().map(str::to_string),
                        extract_revision: args["extract_revision"].as_str().map(str::to_string),
                    },
                ),
            )
            .await
        {
            Ok(created) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": true,
                        "id": created.id,
                        "document_id": created.document_id,
                        "extract_id": created.extract_id,
                        "type": "qa",
                        "message": "Q&A card created successfully"
                    })
                    .to_string(),
                }],
                is_error: Some(false),
            }),
            Err(e) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": card_creation_error(&e)
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            }),
        }
    }

    async fn execute_create_extract(
        &self,
        args: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        let content = args["content"].as_str().ok_or("content is required")?;
        let document_id = args["document_id"]
            .as_str()
            .ok_or("document_id is required")?;
        let note = args["note"].as_str();
        let color = args["color"].as_str();
        let tags = args["tags"].as_array();

        let mut extract = Extract::new(document_id.to_string(), content.to_string());
        if let Some(note) = note {
            extract.notes = Some(note.to_string());
        }
        if let Some(color) = color {
            extract.highlight_color = Some(color.to_string());
        }
        if let Some(tags) = tags {
            extract.tags = tags
                .iter()
                .filter_map(|t| t.as_str().map(|s| s.to_string()))
                .collect();
        }

        match self.repository.create_extract(&extract).await {
            Ok(created) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": true,
                        "id": created.id,
                        "content": created.content,
                        "message": "Extract created successfully"
                    })
                    .to_string(),
                }],
                is_error: Some(false),
            }),
            Err(e) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": card_creation_error(&e)
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            }),
        }
    }

    async fn execute_get_learning_items(
        &self,
        args: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        let document_id = args["document_id"]
            .as_str()
            .ok_or("document_id is required")?;
        let item_type_filter = args["item_type"].as_str();

        match self
            .repository
            .get_learning_items_by_document(document_id)
            .await
        {
            Ok(items) => {
                let filtered: Vec<_> = if let Some(item_type) = item_type_filter {
                    items
                        .into_iter()
                        .filter(|i| format!("{:?}", i.item_type).to_lowercase() == item_type)
                        .collect()
                } else {
                    items
                };

                Ok(ToolCallResult {
                    content: vec![ToolContent {
                        r#type: "text".to_string(),
                        text: json!({
                            "count": filtered.len(),
                            "items": filtered.iter().map(|i| json!({
                                "id": i.id,
                                "type": format!("{:?}", i.item_type).to_lowercase(),
                                "question": i.question,
                                "answer": i.answer,
                                "state": format!("{:?}", i.state).to_lowercase()
                            })).collect::<Vec<_>>()
                        })
                        .to_string(),
                    }],
                    is_error: Some(false),
                })
            }
            Err(e) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": card_creation_error(&e)
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            }),
        }
    }

    async fn execute_get_document_extracts(
        &self,
        args: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        let document_id = args["document_id"]
            .as_str()
            .ok_or("document_id is required")?;

        match self.repository.list_extracts_by_document(document_id).await {
            Ok(extracts) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "count": extracts.len(),
                        "extracts": extracts.iter().map(|e| json!({
                            "id": e.id,
                            "content": e.content,
                            "notes": e.notes,
                            "highlight_color": e.highlight_color,
                            "tags": e.tags
                        })).collect::<Vec<_>>()
                    })
                    .to_string(),
                }],
                is_error: Some(false),
            }),
            Err(e) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": card_creation_error(&e)
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            }),
        }
    }

    async fn execute_get_review_queue(
        &self,
        args: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        let limit = args["limit"].as_u64().unwrap_or(20) as usize;

        match self
            .repository
            .get_due_learning_items(&Utc::now(), None)
            .await
        {
            Ok(items) => {
                let limited: Vec<_> = items.into_iter().take(limit).collect();

                Ok(ToolCallResult {
                    content: vec![ToolContent {
                        r#type: "text".to_string(),
                        text: json!({
                            "count": limited.len(),
                            "items": limited.iter().map(|i| json!({
                                "id": i.id,
                                "type": format!("{:?}", i.item_type).to_lowercase(),
                                "question": i.question,
                                "due_date": i.due_date
                            })).collect::<Vec<_>>()
                        })
                        .to_string(),
                    }],
                    is_error: Some(false),
                })
            }
            Err(e) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": card_creation_error(&e)
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            }),
        }
    }

    async fn execute_submit_review(
        &self,
        args: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        let item_id = args["item_id"].as_str().ok_or("item_id is required")?;
        let rating = args["rating"].as_u64().ok_or("rating is required")?;

        match apply_review(
            self.repository.as_ref(),
            item_id,
            rating as i32,
            0,
            None,
            0.9,
            None,
            false,
            None,
            None,
            false,
            None,
        )
        .await
        {
            Ok(_) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": true,
                        "message": "Review submitted successfully"
                    })
                    .to_string(),
                }],
                is_error: Some(false),
            }),
            Err(e) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": card_creation_error(&e)
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            }),
        }
    }

    async fn execute_reading_continuation_action(
        &self,
        args: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        let cmd: crate::database::reading_continuation::Command =
            serde_json::from_value(args["command"].clone())
                .map_err(|e| format!("Invalid reading continuation command: {e}"))?;
        let context = crate::database::reading_continuation::reader_context(
            self.repository.pool(),
            &cmd.document,
        )
        .await
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "Reading upgrade required".to_string())?;
        if context.owner != cmd.owner || context.generation != cmd.generation {
            return Err("Reading generation changed".to_string());
        }
        let committed = crate::database::reading_continuation::submit(
            self.repository.pool(),
            &context.owner,
            &cmd,
        )
        .await
        .map_err(|e| e.to_string())?;
        Ok(ToolCallResult {
            content: vec![ToolContent {
                r#type: "text".to_string(),
                text: serde_json::to_string(&committed).unwrap_or_default(),
            }],
            is_error: Some(false),
        })
    }

    async fn execute_rate_document(
        &self,
        args: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        use crate::algorithms::DocumentScheduler;
        use crate::models::ReviewRating;

        let document_id = args["document_id"]
            .as_str()
            .ok_or("document_id is required")?;
        let migrated: bool = sqlx::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM reading_projection WHERE document = ?1 AND deleted = 0)",
        )
        .bind(document_id)
        .fetch_one(self.repository.pool())
        .await
        .unwrap_or(false);
        if migrated {
            return Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": "Document rating is refused for migrated documents; use reading_continuation_action"
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            });
        }
        let rating = args["rating"].as_u64().ok_or("rating is required")?;
        let time_taken = args["time_taken"].as_i64().map(|t| t as i32);

        let document = match self.repository.get_document(document_id).await {
            Ok(Some(d)) => d,
            Ok(None) => {
                return Ok(ToolCallResult {
                    content: vec![ToolContent {
                        r#type: "text".to_string(),
                        text: json!({
                            "success": false,
                            "error": "Document not found"
                        })
                        .to_string(),
                    }],
                    is_error: Some(true),
                });
            }
            Err(e) => {
                return Ok(ToolCallResult {
                    content: vec![ToolContent {
                        r#type: "text".to_string(),
                        text: json!({
                            "success": false,
                            "error": card_creation_error(&e)
                        })
                        .to_string(),
                    }],
                    is_error: Some(true),
                });
            }
        };

        let scheduler = DocumentScheduler::default_params();
        let now = Utc::now();

        // Calculate elapsed days since last review
        let elapsed_days = document
            .date_last_reviewed
            .map(|lr| (now - lr).num_seconds() as f64 / 86400.0)
            .unwrap_or_else(|| (now - document.date_added).num_seconds() as f64 / 86400.0)
            .max(0.0);

        let review_rating = ReviewRating::from(rating as i32);

        // Schedule the document using FSRS
        let result = scheduler.schedule_document(
            review_rating,
            document.stability,
            document.difficulty,
            elapsed_days,
        );
        let result = match result {
            Ok(result) => result,
            Err(e) => {
                return Ok(ToolCallResult {
                    content: vec![ToolContent {
                        r#type: "text".to_string(),
                        text: json!({
                            "success": false,
                            "error": card_creation_error(&e)
                        })
                        .to_string(),
                    }],
                    is_error: Some(true),
                });
            }
        };

        let new_reps = document.reps.unwrap_or(0) + 1;
        let new_time_spent = document.total_time_spent.unwrap_or(0) + time_taken.unwrap_or(0);

        match self
            .repository
            .update_document_scheduling(
                &document.id,
                Some(result.next_review),
                Some(result.stability),
                Some(result.difficulty),
                Some(new_reps),
                Some(new_time_spent),
            )
            .await
        {
            Ok(_) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": true,
                        "message": "Document rated successfully",
                        "next_review_date": result.next_review.to_rfc3339(),
                        "stability": result.stability,
                        "difficulty": result.difficulty,
                        "interval_days": result.interval_days
                    })
                    .to_string(),
                }],
                is_error: Some(false),
            }),
            Err(e) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": card_creation_error(&e)
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            }),
        }
    }

    async fn execute_rate_extract(
        &self,
        args: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        use crate::algorithms::DocumentScheduler;
        use crate::models::ReviewRating;

        let extract_id = args["extract_id"]
            .as_str()
            .ok_or("extract_id is required")?;
        let rating = args["rating"].as_u64().ok_or("rating is required")?;
        let _time_taken = args["time_taken"].as_i64().map(|t| t as i32);

        let extract = match self.repository.get_extract(extract_id).await {
            Ok(Some(e)) => e,
            Ok(None) => {
                return Ok(ToolCallResult {
                    content: vec![ToolContent {
                        r#type: "text".to_string(),
                        text: json!({
                            "success": false,
                            "error": "Extract not found"
                        })
                        .to_string(),
                    }],
                    is_error: Some(true),
                });
            }
            Err(e) => {
                return Ok(ToolCallResult {
                    content: vec![ToolContent {
                        r#type: "text".to_string(),
                        text: json!({
                            "success": false,
                            "error": card_creation_error(&e)
                        })
                        .to_string(),
                    }],
                    is_error: Some(true),
                });
            }
        };

        let scheduler = DocumentScheduler::default_params();
        let now = Utc::now();

        // Calculate elapsed days since last review
        let elapsed_days = extract
            .last_review_date
            .map(|lr| (now - lr).num_seconds() as f64 / 86400.0)
            .unwrap_or_else(|| (now - extract.date_created).num_seconds() as f64 / 86400.0)
            .max(0.0);

        let review_rating = ReviewRating::from(rating as i32);

        let current_stability = extract.memory_state.as_ref().map(|ms| ms.stability);
        let current_difficulty = extract.memory_state.as_ref().map(|ms| ms.difficulty);

        // Schedule the extract using FSRS
        let result = scheduler.schedule_document(
            review_rating,
            current_stability,
            current_difficulty,
            elapsed_days,
        );
        let result = match result {
            Ok(result) => result,
            Err(e) => {
                return Ok(ToolCallResult {
                    content: vec![ToolContent {
                        r#type: "text".to_string(),
                        text: json!({
                            "success": false,
                            "error": card_creation_error(&e)
                        })
                        .to_string(),
                    }],
                    is_error: Some(true),
                });
            }
        };

        let new_review_count = extract.review_count + 1;
        let new_reps = extract.reps + 1;
        let last_review = Some(now);

        match self
            .repository
            .update_extract_scheduling(
                &extract.id,
                Some(result.next_review),
                Some(result.stability),
                Some(result.difficulty),
                Some(new_review_count),
                Some(new_reps),
                last_review,
            )
            .await
        {
            Ok(_) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": true,
                        "message": "Extract rated successfully",
                        "next_review_date": result.next_review.to_rfc3339(),
                        "stability": result.stability,
                        "difficulty": result.difficulty,
                        "interval_days": result.interval_days
                    })
                    .to_string(),
                }],
                is_error: Some(false),
            }),
            Err(e) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": card_creation_error(&e)
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            }),
        }
    }

    async fn execute_get_statistics(
        &self,
        _args: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        let docs = self.repository.list_documents().await.unwrap_or_default();
        let items = self
            .repository
            .get_all_learning_items()
            .await
            .unwrap_or_default();

        Ok(ToolCallResult {
            content: vec![ToolContent {
                r#type: "text".to_string(),
                text: json!({
                    "documents": docs.len(),
                    "learning_items": items.len(),
                    "reviews": items.iter().map(|i| i.review_count).sum::<i32>(),
                    "due_today": items.iter().filter(|i| i.due_date <= Utc::now()).count()
                })
                .to_string(),
            }],
            is_error: Some(false),
        })
    }

    async fn execute_add_pdf_selection(
        &self,
        args: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        let document_id = args["document_id"]
            .as_str()
            .ok_or("document_id is required")?;
        let page_number = args["page_number"]
            .as_u64()
            .ok_or("page_number is required")?;
        let selection = args["selection"].as_str().ok_or("selection is required")?;

        let mut extract = Extract::new(document_id.to_string(), selection.to_string());
        extract.page_number = Some(page_number as i32);
        extract.highlight_color = Some("yellow".to_string());

        match self.repository.create_extract(&extract).await {
            Ok(created) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": true,
                        "id": created.id,
                        "page_number": page_number,
                        "message": "PDF selection added successfully"
                    })
                    .to_string(),
                }],
                is_error: Some(false),
            }),
            Err(e) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": card_creation_error(&e)
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            }),
        }
    }

    async fn execute_batch_create_cards(
        &self,
        args: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        let cards = args["cards"].as_array().ok_or("cards array is required")?;
        let (document_id, extract_id) = self.card_source(&args).await?;
        let shared_source = validated_card_source_reference(&args, document_id.as_deref())?;
        let image_asset_ids = args["image_asset_ids"].as_array();
        let shared_tags: Vec<String> = args["tags"]
            .as_array()
            .map(|tags| {
                tags.iter()
                    .filter_map(|tag| tag.as_str().map(|value| value.to_string()))
                    .collect()
            })
            .unwrap_or_default();
        let mut results = vec![];

        for (index, card) in cards.iter().enumerate() {
            let proposal_id = card["proposal_id"]
                .as_str()
                .map(str::to_string)
                .or_else(|| {
                    args["acceptance_id"]
                        .as_str()
                        .map(|key| format!("{key}:{index}"))
                });
            let mut item = match build_batch_card(
                card,
                document_id.as_deref(),
                extract_id.as_deref(),
                shared_source.as_deref(),
                &shared_tags,
                image_asset_ids,
            ) {
                Ok(item) => item,
                Err(error) => {
                    results.push(
                        json!({ "success": false, "proposal_id": proposal_id, "error": error }),
                    );
                    continue;
                }
            };
            item.acceptance_id = args["acceptance_id"].as_str().map(str::to_string);
            item.proposal_id = card["proposal_id"]
                .as_str()
                .map(str::to_string)
                .or_else(|| {
                    item.acceptance_id
                        .as_ref()
                        .map(|key| format!("{key}:{index}"))
                });
            let result = match self
                .repository
                .create_learning_item_with_source(
                    &item,
                    Some(
                        &crate::database::learning_item_source::ExpectedLearningSource {
                            document_revision: args["source_revision"].as_str().map(str::to_string),
                            extract_revision: args["extract_revision"].as_str().map(str::to_string),
                        },
                    ),
                )
                .await
            {
                Ok(created) => {
                    json!({ "success": true, "id": created.id, "proposal_id": proposal_id })
                }
                Err(error) => {
                    json!({ "success": false, "proposal_id": proposal_id, "error": card_creation_error(&error) })
                }
            };
            results.push(result);
        }

        Ok(ToolCallResult {
            content: vec![ToolContent {
                r#type: "text".to_string(),
                text: json!({
                    "created": results.iter().filter(|result| result["success"] == true).count(),
                    "attempted": cards.len(),
                    "document_id": document_id,
                    "extract_id": extract_id,
                    "results": results
                })
                .to_string(),
            }],
            is_error: Some(false),
        })
    }

    async fn execute_get_queue_documents(
        &self,
        args: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        let count = args["count"].as_u64().unwrap_or(10) as usize;

        match self.repository.list_documents().await {
            Ok(docs) => {
                let queued: Vec<_> = docs
                    .into_iter()
                    .filter(|d| !d.is_archived)
                    .take(count)
                    .collect();

                Ok(ToolCallResult {
                    content: vec![ToolContent {
                        r#type: "text".to_string(),
                        text: json!({
                            "count": queued.len(),
                            "documents": queued.iter().map(|d| json!({
                                "id": d.id,
                                "title": d.title,
                                "file_type": format!("{:?}", d.file_type).to_lowercase(),
                                "priority_score": d.priority_score
                            })).collect::<Vec<_>>()
                        })
                        .to_string(),
                    }],
                    is_error: Some(false),
                })
            }
            Err(e) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": card_creation_error(&e)
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            }),
        }
    }

    async fn execute_extract_video_snippet(
        &self,
        args: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        let document_id = args["document_id"].as_str();
        let url = args["url"].as_str();
        let description = args["description"].as_str();
        let start_time = args["start_time"].as_f64();
        let end_time = args["end_time"].as_f64();
        let title = args["title"].as_str();
        let tags = args["tags"].as_array();
        let add_to_queue = args["add_to_queue"].as_bool().unwrap_or(true);
        let initial_review_date = args["initial_review_date"]
            .as_str()
            .map(|value| {
                chrono::DateTime::parse_from_rfc3339(value)
                    .map(|date| date.with_timezone(&Utc))
                    .map_err(|_| "initial_review_date must be an RFC3339 timestamp".to_string())
            })
            .transpose()?;

        // Find the video document
        let doc = if let Some(doc_id) = document_id {
            self.repository
                .get_document(doc_id)
                .await
                .map_err(|e| e.to_string())?
                .ok_or_else(|| format!("Document with ID '{}' not found", doc_id))?
        } else if let Some(video_url) = url {
            // Try to find by URL in documents
            let docs = self
                .repository
                .list_documents()
                .await
                .map_err(|e| e.to_string())?;
            docs.into_iter()
                .find(|d| {
                    d.file_path.contains(video_url)
                        || d.file_path
                            .contains(&video_url.replace("https://", "").replace("http://", ""))
                })
                .ok_or_else(|| format!("No document found for URL '{}'", video_url))?
        } else {
            return Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": "Either document_id or url must be provided"
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            });
        };

        // Verify it's a video
        if !matches!(doc.file_type, FileType::Video) {
            return Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": format!("Document is not a video (file type: {:?})", doc.file_type)
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            });
        }

        let segments: Vec<TranscriptSegment> =
            match self.repository.get_video_transcript(&doc.id).await {
                Ok(Some((_transcript, segments_json))) => {
                    serde_json::from_str(&segments_json).unwrap_or_default()
                }
                _ => Vec::new(),
            };

        if segments.is_empty() {
            return Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": "No transcript available for this video. Please import the transcript first."
                    }).to_string(),
                }],
                is_error: Some(true),
            });
        }

        // Find matching segment(s) based on parameters
        let (found_start, found_end, found_text) = if let (Some(start), Some(end)) =
            (start_time, end_time)
        {
            // Direct time range provided
            let text: String = segments
                .iter()
                .filter(|s| s.start >= start && (s.start + s.duration) <= end)
                .map(|s| s.text.clone())
                .collect::<Vec<_>>()
                .join(" ");
            (start, end, text)
        } else if let Some(desc) = description {
            // Search for the description in the transcript
            let desc_lower = desc.to_lowercase();
            let mut best_match: Option<(usize, f64, f64, String)> = None;
            let mut best_score = 0;

            // Simple substring search with some context
            for (i, segment) in segments.iter().enumerate() {
                let text_lower = segment.text.to_lowercase();
                if text_lower.contains(&desc_lower) {
                    // Found a match, get some context (up to 30 seconds before and after)
                    let context_start = segment.start.max(0.0);
                    let context_end = (segment.start + segment.duration + 30.0).min(
                        segments
                            .last()
                            .map(|s| s.start + s.duration)
                            .unwrap_or(3600.0),
                    );

                    // Collect text in range
                    let text: String = segments
                        .iter()
                        .filter(|s| {
                            s.start >= context_start && (s.start + s.duration) <= context_end
                        })
                        .map(|s| s.text.clone())
                        .collect::<Vec<_>>()
                        .join(" ");

                    // Score based on exact match
                    let score = if text_lower == desc_lower { 100 } else { 50 };

                    if score > best_score {
                        best_score = score;
                        best_match = Some((i, context_start, context_end, text));
                    }
                }
            }

            match best_match {
                Some((_, start, end, text)) => (start, end, text),
                None => {
                    return Ok(ToolCallResult {
                        content: vec![ToolContent {
                            r#type: "text".to_string(),
                            text: json!({
                                "success": false,
                                "error": format!("No transcript segment found matching description: '{}'", desc),
                                "hint": "Try a different description or provide start_time and end_time directly"
                            }).to_string(),
                        }],
                        is_error: Some(true),
                    });
                }
            }
        } else {
            // No search criteria provided, get first 2 minutes
            let end = segments
                .iter()
                .find(|s| s.start + s.duration >= 120.0)
                .map(|s| s.start + s.duration)
                .unwrap_or_else(|| {
                    segments
                        .last()
                        .map(|s| s.start + s.duration)
                        .unwrap_or(120.0)
                });

            let text: String = segments
                .iter()
                .filter(|s| s.start >= 0.0 && (s.start + s.duration) <= end)
                .map(|s| s.text.clone())
                .collect::<Vec<_>>()
                .join(" ");
            (0.0, end, text)
        };

        // Generate title if not provided
        let extract_title = if let Some(t) = title {
            t.to_string()
        } else if let Some(desc) = description {
            // Generate from description (capitalize first letter)
            let mut chars = desc.chars();
            match chars.next() {
                None => String::new(),
                Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
            }
        } else {
            format!("Segment at {}", format_seconds(found_start))
        };

        let mut extract = VideoExtract::new(doc.id.clone(), found_start, found_end, extract_title);
        extract.transcript_text = Some(found_text);
        if let Some(tags_arr) = tags {
            extract.tags = tags_arr
                .iter()
                .filter_map(|t| t.as_str().map(|s| s.to_string()))
                .collect();
        }

        match self
            .repository
            .create_video_extract_with_intent(
                extract,
                add_to_queue,
                initial_review_date,
                Utc::now(),
            )
            .await
        {
            Ok(created) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": true,
                        "id": created.id,
                        "title": created.title,
                        "start_time": created.start_time,
                        "end_time": created.end_time,
                        "duration": created.duration(),
                        "time_range": created.format_time_range(),
                        "document_id": created.document_id,
                        "document_title": doc.title,
                        "transcript_preview": created.transcript_preview(),
                        "add_to_queue": add_to_queue,
                        "next_review_date": created.next_review_date,
                        "message": "Video extract created successfully"
                    })
                    .to_string(),
                }],
                is_error: Some(false),
            }),
            Err(e) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": card_creation_error(&e)
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            }),
        }
    }

    async fn execute_get_video_extracts(
        &self,
        args: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        let document_id = args["document_id"]
            .as_str()
            .ok_or("document_id is required")?;

        match self
            .repository
            .get_video_extracts_by_document(document_id)
            .await
        {
            Ok(extracts) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "count": extracts.len(),
                        "extracts": extracts.iter().map(|e| json!({
                            "id": e.id,
                            "title": e.title,
                            "start_time": e.start_time,
                            "end_time": e.end_time,
                            "duration": e.duration(),
                            "time_range": e.format_time_range(),
                            "transcript_preview": e.transcript_preview(),
                            "tags": e.tags,
                            "next_review_date": e.next_review_date,
                            "review_count": e.review_count
                        })).collect::<Vec<_>>()
                    })
                    .to_string(),
                }],
                is_error: Some(false),
            }),
            Err(e) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": card_creation_error(&e)
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            }),
        }
    }

    async fn execute_get_video_transcript(
        &self,
        args: serde_json::Value,
    ) -> Result<ToolCallResult, String> {
        let document_id = args["document_id"]
            .as_str()
            .ok_or("document_id is required")?;

        // First verify document exists
        let _doc = match self.repository.get_document(document_id).await {
            Ok(Some(d)) => d,
            Ok(None) => {
                return Ok(ToolCallResult {
                    content: vec![ToolContent {
                        r#type: "text".to_string(),
                        text: json!({
                            "success": false,
                            "error": "Document not found"
                        })
                        .to_string(),
                    }],
                    is_error: Some(true),
                });
            }
            Err(e) => {
                return Ok(ToolCallResult {
                    content: vec![ToolContent {
                        r#type: "text".to_string(),
                        text: json!({
                            "success": false,
                            "error": card_creation_error(&e)
                        })
                        .to_string(),
                    }],
                    is_error: Some(true),
                });
            }
        };

        match self.repository.get_video_transcript(document_id).await {
            Ok(Some((transcript, segments_json))) => {
                let segments: Vec<serde_json::Value> =
                    serde_json::from_str(&segments_json).unwrap_or_default();

                Ok(ToolCallResult {
                    content: vec![ToolContent {
                        r#type: "text".to_string(),
                        text: json!({
                            "success": true,
                            "document_id": document_id,
                            "transcript": transcript,
                            "segments_count": segments.len(),
                            "segments": segments
                        })
                        .to_string(),
                    }],
                    is_error: Some(false),
                })
            }
            Ok(None) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": "No transcript found for this video"
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            }),
            Err(e) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": card_creation_error(&e)
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            }),
        }
    }
    async fn execute_create_deck(&self, args: serde_json::Value) -> Result<ToolCallResult, String> {
        let name = args["name"].as_str().ok_or("name is required")?;
        let tags = args["tags"].as_array();

        let deck_tags: Vec<String> = if let Some(tags) = tags {
            tags.iter()
                .filter_map(|t| t.as_str().map(|s| s.to_string()))
                .collect()
        } else {
            vec![name.to_string()]
        };

        Ok(ToolCallResult {
            content: vec![ToolContent {
                r#type: "text".to_string(),
                text: json!({
                    "success": true,
                    "name": name,
                    "tags": deck_tags,
                    "message": format!("Deck '{}' created successfully", name)
                })
                .to_string(),
            }],
            is_error: Some(false),
        })
    }

    async fn execute_list_decks(&self, _args: serde_json::Value) -> Result<ToolCallResult, String> {
        // Collect unique deck: tags from learning items
        match self.repository.get_all_learning_items().await {
            Ok(items) => {
                let mut deck_names: HashSet<String> = HashSet::new();
                for item in &items {
                    for tag in &item.tags {
                        if let Some(name) = tag.strip_prefix("deck:") {
                            deck_names.insert(name.to_string());
                        } else if !tag.contains(':') {
                            // Also collect plain tags that could be deck names
                            deck_names.insert(tag.clone());
                        }
                    }
                }

                let decks: Vec<_> = deck_names.into_iter().collect();

                Ok(ToolCallResult {
                    content: vec![ToolContent {
                        r#type: "text".to_string(),
                        text: json!({
                            "count": decks.len(),
                            "decks": decks
                        })
                        .to_string(),
                    }],
                    is_error: Some(false),
                })
            }
            Err(e) => Ok(ToolCallResult {
                content: vec![ToolContent {
                    r#type: "text".to_string(),
                    text: json!({
                        "success": false,
                        "error": e.to_string()
                    })
                    .to_string(),
                }],
                is_error: Some(true),
            }),
        }
    }
}

fn optional_card_source_id<'a>(
    args: &'a serde_json::Value,
    name: &str,
) -> Result<Option<&'a str>, String> {
    match args.get(name) {
        None | Some(serde_json::Value::Null) => Ok(None),
        Some(serde_json::Value::String(value)) if !value.trim().is_empty() => {
            Ok(Some(value.trim()))
        }
        Some(_) => Err(format!(
            "The source {name} is invalid. Select the source again before saving."
        )),
    }
}

fn build_batch_card(
    card: &serde_json::Value,
    document_id: Option<&str>,
    extract_id: Option<&str>,
    shared_source: Option<&str>,
    shared_tags: &[String],
    image_asset_ids: Option<&Vec<serde_json::Value>>,
) -> Result<LearningItem, String> {
    let question = card["question"]
        .as_str()
        .filter(|text| !text.trim().is_empty());
    let answer = card["answer"].as_str();
    let card_type = card["type"].as_str().unwrap_or("flashcard");
    if question.is_none()
        || !matches!(card_type, "qa" | "cloze" | "flashcard" | "basic")
        || (card_type != "cloze" && answer.is_none_or(|text| text.trim().is_empty()))
    {
        return Err("The card is missing required content or has an unsupported type.".into());
    }
    let source = match card.get("source") {
        Some(source) => validated_card_source_reference(&json!({ "source": source }), document_id)?,
        None => shared_source.map(str::to_string),
    };
    let item_type = match card_type {
        "qa" => ItemType::Qa,
        "cloze" => ItemType::Cloze,
        _ => ItemType::Flashcard,
    };
    let question = question.expect("validated question");
    let mut item = LearningItem::new(item_type, question.to_string());
    item.answer = answer.map(str::to_string);
    item.document_id = document_id.map(str::to_string);
    item.extract_id = extract_id.map(str::to_string);
    if card_type == "cloze" {
        item.cloze_text = Some(question.to_string());
    }
    item.tags = merge_batch_card_tags(shared_tags, card);
    if extract_id.is_none() {
        item.source_reference = source;
    }
    if let Some(ids) = image_asset_ids {
        item.image_asset_ids = ids
            .iter()
            .filter_map(|value| value.as_str().map(str::to_string))
            .collect();
    }
    Ok(item)
}

fn validated_card_source_reference(
    args: &serde_json::Value,
    document_id: Option<&str>,
) -> Result<Option<String>, String> {
    let Some(source) = args.get("source").filter(|source| !source.is_null()) else {
        return Ok(None);
    };
    let source_document = source
        .get("document_id")
        .and_then(|value| value.as_str())
        .map(str::trim);
    if source_document != document_id || document_id.is_none() {
        return Err("The card's source does not match the selected document.".into());
    }
    source_reference_from_args(args).map(Some).ok_or_else(|| {
        "The card's source passage is invalid. Select it again before saving.".into()
    })
}

fn merge_batch_card_tags(shared_tags: &[String], card: &serde_json::Value) -> Vec<String> {
    let mut merged = shared_tags.to_vec();
    if let Some(card_tags) = card["tags"].as_array() {
        for tag in card_tags.iter().filter_map(|tag| tag.as_str()) {
            if !merged.iter().any(|existing| existing == tag) {
                merged.push(tag.to_string());
            }
        }
    }
    merged
}

/// Build the serialized `CardSourceReference` provenance envelope from an
/// optional tool-call `source` argument. Shape:
/// `{ document_id, excerpt, kind?, page_number?, scroll_percent?,
///    time_seconds?, segment_id?, section_label? }`.
/// Returns `None` when the argument is absent or lacks a document id and
/// excerpt — an absent anchor beats a partial one.
fn source_reference_from_args(args: &serde_json::Value) -> Option<String> {
    let source = args.get("source")?.as_object()?;
    let document_id = source.get("document_id")?.as_str()?.trim();
    if document_id.is_empty() {
        return None;
    }
    let raw_excerpt = source.get("excerpt").and_then(|v| v.as_str()).unwrap_or("");
    let excerpt: String = raw_excerpt.trim().chars().take(300).collect();
    if excerpt.is_empty() {
        return None;
    }

    let mut locator = serde_json::Map::new();
    locator.insert(
        "kind".into(),
        json!(source
            .get("kind")
            .and_then(|v| v.as_str())
            .unwrap_or("html")),
    );
    if let Some(page) = source.get("page_number").and_then(|v| v.as_i64()) {
        locator.insert("pageNumber".into(), json!(page));
    }
    if let Some(percent) = source.get("scroll_percent").and_then(|v| v.as_f64()) {
        locator.insert("scrollPercent".into(), json!(percent));
    }
    if let Some(seconds) = source.get("time_seconds").and_then(|v| v.as_f64()) {
        locator.insert("timeSeconds".into(), json!(seconds));
    }
    if let Some(segment) = source.get("segment_id").and_then(|v| v.as_str()) {
        locator.insert("segmentId".into(), json!(segment));
    }
    locator.insert("textQuote".into(), json!(excerpt));

    let envelope = json!({
        "version": 1,
        "document_id": document_id,
        "locator": locator,
        "excerpt": excerpt,
        "section_label": source.get("section_label").and_then(|v| v.as_str()),
        "captured_at": chrono::Utc::now().to_rfc3339(),
    });
    Some(envelope.to_string())
}

/// Format seconds as MM:SS or HH:MM:SS
fn format_seconds(seconds: f64) -> String {
    let total_seconds = seconds as i64;
    let hours = total_seconds / 3600;
    let minutes = (total_seconds % 3600) / 60;
    let secs = total_seconds % 60;

    if hours > 0 {
        format!("{}:{:02}:{:02}", hours, minutes, secs)
    } else {
        format!("{}:{:02}", minutes, secs)
    }
}

#[cfg(test)]
mod tests {
    use super::{merge_batch_card_tags, MCPToolRegistry};
    use crate::issue6_test_support::{issue6_repository, CARD_IDS, DOCUMENT_ID, EXTRACT_ID};
    use serde_json::json;
    use std::sync::Arc;

    #[test]
    fn batch_cards_keep_document_deck_and_card_specific_tags() {
        let shared = vec!["deck:A New Theory of Intelligence".to_string()];
        let card = json!({ "tags": ["chapter:008", "deck:A New Theory of Intelligence"] });

        assert_eq!(
            merge_batch_card_tags(&shared, &card),
            vec![
                "deck:A New Theory of Intelligence".to_string(),
                "chapter:008".to_string(),
            ],
        );
    }

    #[tokio::test]
    async fn issue6_extract_source_creates_card_with_real_parent_and_extract() {
        let repo = issue6_repository().await;
        let registry = MCPToolRegistry::new(Arc::new(repo.clone()));
        let result = registry
            .execute_create_qa_card(json!({
                "document_id": format!("extract:{EXTRACT_ID}"),
                "question": "Fixture question?", "answer": "Fixture answer"
            }))
            .await
            .expect("tool result");
        assert_eq!(result.is_error, Some(false));
        let payload: serde_json::Value = serde_json::from_str(&result.content[0].text).unwrap();
        let card = repo
            .get_learning_item_by_id(payload["id"].as_str().unwrap())
            .await
            .unwrap()
            .unwrap();
        assert_eq!(card.document_id.as_deref(), Some(DOCUMENT_ID));
        assert_eq!(card.extract_id.as_deref(), Some(EXTRACT_ID));

        let invalid = registry
            .execute_create_qa_card(json!({
                "document_id": "issue6-html", "extract_id": EXTRACT_ID,
                "question": "Wrong parent?", "answer": "No"
            }))
            .await;
        assert!(invalid.is_err());
        let after: i64 = sqlx::query_scalar("SELECT count(*) FROM learning_items")
            .fetch_one(repo.pool())
            .await
            .unwrap();
        assert_eq!(after, CARD_IDS.len() as i64 + 1);
    }

    #[tokio::test]
    async fn issue6_batch_cloze_persists_source_and_reports_partial_failure() {
        let repo = issue6_repository().await;
        let registry = MCPToolRegistry::new(Arc::new(repo.clone()));
        let result = registry
            .execute_batch_create_cards(json!({
                "document_id": format!("extract:{EXTRACT_ID}"),
                "cards": [
                    {"type": "cloze", "question": "The {{c1::answer}} is hidden."},
                    {"type": "qa", "question": "Missing answer"}
                ]
            }))
            .await
            .expect("batch result");
        let payload: serde_json::Value = serde_json::from_str(&result.content[0].text).unwrap();
        assert_eq!(payload["attempted"], 2);
        assert_eq!(payload["created"], 1);
        assert_eq!(payload["results"][1]["success"], false);
        let id = payload["results"][0]["id"].as_str().unwrap();
        let card = repo.get_learning_item_by_id(id).await.unwrap().unwrap();
        assert_eq!(
            card.cloze_text.as_deref(),
            Some("The {{c1::answer}} is hidden.")
        );
        assert_eq!(card.extract_id.as_deref(), Some(EXTRACT_ID));
    }
}

fn card_creation_error(error: &crate::error::PlethoraError) -> String {
    tracing::warn!("Card creation failed: {}", error);
    match error {
        crate::error::PlethoraError::InvalidInput(message)
        | crate::error::PlethoraError::NotFound(message) => message.clone(),
        _ => {
            "The card could not be saved locally. Keep the draft and retry or reselect its source."
                .into()
        }
    }
}
