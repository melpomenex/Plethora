//! Text extraction for imported formats that use the generic document type.

use crate::error::{PlethoraError, Result};
use crate::processor::ExtractedContent;
use quick_xml::{events::Event, Reader};
use std::io::{Read, Write};
use std::path::Path;
use zip::{write::FileOptions, ZipArchive, ZipWriter};

const MAX_EXTRACTED_BYTES: u64 = 4 * 1024 * 1024;

pub async fn extract_other_content(file_path: &str) -> Result<ExtractedContent> {
    let path = Path::new(file_path);
    let extension = path
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase();

    let text = match extension.as_str() {
        "json" | "csv" => read_text(path)?,
        "rtf" => rtf_to_text(&read_text(path)?),
        "docx" => extract_zip_xml(path, &["word/document.xml"], false)?,
        "pptx" => extract_zip_xml(path, &[], true)?,
        "odt" => extract_zip_xml(path, &["content.xml"], false)?,
        _ => String::new(),
    };

    Ok(ExtractedContent {
        text,
        title: None,
        author: None,
        page_count: None,
        metadata: serde_json::json!({ "format": extension }),
    })
}

fn read_text(path: &Path) -> Result<String> {
    let metadata = std::fs::metadata(path)?;
    if metadata.len() > MAX_EXTRACTED_BYTES {
        return Err(PlethoraError::InvalidInput(
            "Text extraction is limited to 4 MiB per imported document".into(),
        ));
    }
    Ok(std::fs::read_to_string(path)?)
}

fn extract_zip_xml(path: &Path, exact_names: &[&str], all_slides: bool) -> Result<String> {
    let file = std::fs::File::open(path)?;
    let mut archive = ZipArchive::new(file)
        .map_err(|_| PlethoraError::InvalidInput("Invalid office document archive".into()))?;
    let mut names: Vec<String> = if all_slides {
        archive
            .file_names()
            .filter(|name| name.starts_with("ppt/slides/slide") && name.ends_with(".xml"))
            .map(str::to_owned)
            .collect()
    } else {
        exact_names.iter().map(|name| (*name).to_owned()).collect()
    };
    names.sort();
    if !all_slides
        && names
            .iter()
            .all(|name| !archive.file_names().any(|entry| entry == name))
    {
        return Err(PlethoraError::InvalidInput(
            "Office document text could not be found".into(),
        ));
    }

    let mut result = String::new();
    for name in names {
        let mut entry = archive.by_name(&name).map_err(|_| {
            PlethoraError::InvalidInput("Office document text could not be read".into())
        })?;
        if entry.size() > MAX_EXTRACTED_BYTES {
            return Err(PlethoraError::InvalidInput(
                "Office text extraction is limited to 4 MiB per imported document".into(),
            ));
        }
        let mut xml = Vec::with_capacity(entry.size() as usize);
        entry.take(MAX_EXTRACTED_BYTES + 1).read_to_end(&mut xml)?;
        if xml.len() as u64 > MAX_EXTRACTED_BYTES {
            return Err(PlethoraError::InvalidInput(
                "Office text extraction is limited to 4 MiB per imported document".into(),
            ));
        }
        let text = extract_xml_text(&xml)?;
        if !text.trim().is_empty() {
            if !result.is_empty() {
                result.push('\n');
            }
            result.push_str(&text);
        }
    }
    Ok(result)
}

fn extract_xml_text(xml: &[u8]) -> Result<String> {
    let mut reader = Reader::from_reader(xml);
    reader.config_mut().trim_text(false);
    let mut output = String::new();
    let mut buffer = Vec::new();
    loop {
        match reader.read_event_into(&mut buffer) {
            Ok(Event::Text(text)) => {
                let value = text.unescape().map_err(|_| {
                    PlethoraError::InvalidInput("Invalid office document text".into())
                })?;
                output.push_str(&value);
            }
            Ok(Event::End(tag)) if matches!(tag.local_name().as_ref(), b"p" | b"h" | b"li") => {
                output.push('\n');
            }
            Ok(Event::Eof) => break,
            Ok(_) => {}
            Err(_) => {
                return Err(PlethoraError::InvalidInput(
                    "Invalid office document XML".into(),
                ))
            }
        }
        buffer.clear();
    }
    Ok(output
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .collect::<Vec<_>>()
        .join("\n"))
}

fn rtf_to_text(rtf: &str) -> String {
    let mut output = String::new();
    let mut chars = rtf.chars().peekable();
    while let Some(ch) = chars.next() {
        match ch {
            '{' | '}' | '\r' | '\n' => {}
            '\\' => match chars.next() {
                Some(escaped @ ('\\' | '{' | '}')) => output.push(escaped),
                Some('\'') => {
                    chars.next();
                    chars.next();
                }
                Some(next) if next.is_ascii_alphabetic() => {
                    let mut word = String::from(next);
                    while chars
                        .peek()
                        .is_some_and(|value| value.is_ascii_alphabetic())
                    {
                        word.push(chars.next().unwrap_or_default());
                    }
                    let mut parameter = String::new();
                    while chars
                        .peek()
                        .is_some_and(|value| value.is_ascii_digit() || *value == '-')
                    {
                        parameter.push(chars.next().unwrap_or_default());
                    }
                    if chars.peek() == Some(&' ') {
                        chars.next();
                    }
                    match word.as_str() {
                        "par" | "line" => output.push('\n'),
                        "tab" => output.push('\t'),
                        "u" => {
                            if let Ok(value) = parameter.parse::<i32>() {
                                if let Some(value) = u32::try_from(value.rem_euclid(65_536))
                                    .ok()
                                    .and_then(char::from_u32)
                                {
                                    output.push(value);
                                }
                            }
                            if chars
                                .peek()
                                .is_some_and(|value| !value.is_ascii_alphanumeric())
                            {
                                chars.next();
                            }
                        }
                        _ => {}
                    }
                }
                Some(_) | None => {}
            },
            _ => output.push(ch),
        }
    }
    output
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .collect::<Vec<_>>()
        .join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    fn write_office_archive(path: &Path, entries: &[(&str, &str)]) {
        let file = std::fs::File::create(path).expect("create fixture");
        let mut writer = ZipWriter::new(file);
        for (name, value) in entries {
            writer
                .start_file(*name, FileOptions::default())
                .expect("start entry");
            writer.write_all(value.as_bytes()).expect("write entry");
        }
        writer.finish().expect("finish archive");
    }

    #[tokio::test]
    async fn extracts_plain_text_and_office_document_paragraphs() {
        let temp = tempdir().expect("temp dir");
        let csv = temp.path().join("data.csv");
        std::fs::write(&csv, "name,value\nAda,42\n").expect("write csv");
        assert_eq!(
            extract_other_content(csv.to_str().unwrap())
                .await
                .unwrap()
                .text,
            "name,value\nAda,42\n"
        );

        let docx = temp.path().join("notes.docx");
        write_office_archive(&docx, &[("word/document.xml", "<w:document xmlns:w=\"w\"><w:p><w:r><w:t>First paragraph</w:t></w:r></w:p><w:p><w:r><w:t>Second &amp; last</w:t></w:r></w:p></w:document>")]);
        assert_eq!(
            extract_other_content(docx.to_str().unwrap())
                .await
                .unwrap()
                .text,
            "First paragraph\nSecond & last"
        );
    }

    #[tokio::test]
    async fn extracts_slide_text_and_strips_rtf_controls() {
        let temp = tempdir().expect("temp dir");
        let pptx = temp.path().join("slides.pptx");
        write_office_archive(
            &pptx,
            &[
                (
                    "ppt/slides/slide1.xml",
                    "<p:p xmlns:p=\"p\"><a:t xmlns:a=\"a\">One</a:t></p:p>",
                ),
                (
                    "ppt/slides/slide2.xml",
                    "<p:p xmlns:p=\"p\"><a:t xmlns:a=\"a\">Two</a:t></p:p>",
                ),
            ],
        );
        assert_eq!(
            extract_other_content(pptx.to_str().unwrap())
                .await
                .unwrap()
                .text,
            "One\nTwo"
        );
        assert_eq!(
            rtf_to_text(r#"{\rtf1 Hello\par World\tab!}"#),
            "Hello\nWorld\t!"
        );
    }
}
