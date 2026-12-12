use base64::Engine;
use serde::{Deserialize, Serialize};

pub const MAX_SVG_INPUT_BYTES: usize = 256 * 1024;
pub const MAX_PNG_DIMENSION: u32 = 2048;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenderedPng {
    pub data_url: String,
    pub width: u32,
    pub height: u32,
}

fn validate_svg_input(svg: &str) -> Result<(), String> {
    if svg.trim().is_empty() {
        return Err("SVG input is empty".to_string());
    }
    if svg.len() > MAX_SVG_INPUT_BYTES {
        return Err(format!(
            "SVG input exceeds maximum size of {} bytes",
            MAX_SVG_INPUT_BYTES
        ));
    }

    let lower = svg.to_ascii_lowercase();
    let forbidden_tokens = [
        "<!doctype",
        "<!entity",
        "<script",
        "<foreignobject",
        "http://",
        "https://",
        "file://",
        "javascript:",
    ];

    for token in forbidden_tokens {
        // Allow standard SVG/XLink namespace URIs in xmlns declarations
        if token == "http://" {
            // Reject any http:// that is not the standard W3C SVG or XLink namespace URI
            let mut search_from = 0;
            while let Some(idx) = lower[search_from..].find("http://") {
                let abs = search_from + idx;
                let rest = &lower[abs..];
                if !rest.starts_with("http://www.w3.org/2000/svg")
                    && !rest.starts_with("http://www.w3.org/1999/xlink")
                {
                    return Err("Forbidden external http:// reference in SVG".to_string());
                }
                search_from = abs + 7;
            }
            continue;
        }
        if lower.contains(token) {
            return Err(format!("Forbidden construct '{}' in SVG", token));
        }
    }

    Ok(())
}

pub fn render_svg_to_png(
    svg: &str,
    width: u32,
    height: u32,
    transparent: bool,
) -> Result<RenderedPng, String> {
    validate_svg_input(svg)?;

    let opt = resvg::usvg::Options::default();
    let font_resolver = resvg::usvg::FontdbResolver::new(|| {
        let mut db = resvg::usvg::fontdb::Database::new();
        db.load_system_fonts();
        db
    });
    let resolvers = resvg::usvg::Resolvers {
        font: &font_resolver,
        ..Default::default()
    };

    let tree = resvg::usvg::Tree::from_str(svg, &opt, &resolvers)
        .map_err(|e| format!("Failed to parse SVG: {}", e))?;

    let tree_size = tree.size();
    let target_w = if width > 0 {
        width.min(MAX_PNG_DIMENSION)
    } else {
        (tree_size.width().ceil() as u32).clamp(1, MAX_PNG_DIMENSION)
    };
    let target_h = if height > 0 {
        height.min(MAX_PNG_DIMENSION)
    } else {
        (tree_size.height().ceil() as u32).clamp(1, MAX_PNG_DIMENSION)
    };

    let mut pixmap = resvg::tiny_skia::Pixmap::new(target_w, target_h)
        .ok_or_else(|| format!("Failed to allocate {}x{} pixmap", target_w, target_h))?;

    if !transparent {
        pixmap.fill(resvg::tiny_skia::Color::WHITE);
    }

    let scale_x = target_w as f32 / tree_size.width().max(1.0);
    let scale_y = target_h as f32 / tree_size.height().max(1.0);
    let transform = resvg::tiny_skia::Transform::from_scale(scale_x, scale_y);

    resvg::render(&tree, transform, &mut pixmap.as_mut());

    let png_bytes = pixmap
        .encode_png()
        .map_err(|e| format!("Failed to encode PNG: {}", e))?;
    let encoded = base64::engine::general_purpose::STANDARD.encode(&png_bytes);

    Ok(RenderedPng {
        data_url: format!("data:image/png;base64,{}", encoded),
        width: target_w,
        height: target_h,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_basic_svg_to_png() {
        let svg = r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"><rect x="10" y="10" width="80" height="60" fill="#2563eb"/></svg>"##;
        let result = render_svg_to_png(svg, 200, 160, false).expect("render should succeed");
        assert_eq!(result.width, 200);
        assert_eq!(result.height, 160);
        assert!(result.data_url.starts_with("data:image/png;base64,"));
    }

    #[test]
    fn clamps_output_dimensions_to_2048() {
        let svg = r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="red"/></svg>"#;
        let result = render_svg_to_png(svg, 4096, 4096, true).expect("render should succeed");
        assert_eq!(result.width, MAX_PNG_DIMENSION);
        assert_eq!(result.height, MAX_PNG_DIMENSION);
    }

    #[test]
    fn rejects_forbidden_svg_constructs() {
        let script_svg = r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><script>alert(1)</script></svg>"#;
        assert!(render_svg_to_png(script_svg, 100, 100, false).is_err());

        let doctype_svg = r#"<!DOCTYPE svg><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="10" height="10"/></svg>"#;
        assert!(render_svg_to_png(doctype_svg, 100, 100, false).is_err());

        let external_svg = r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><image href="https://evil.example/a.png"/></svg>"#;
        assert!(render_svg_to_png(external_svg, 100, 100, false).is_err());
    }

    #[test]
    fn rejects_oversized_svg_input() {
        let padding = " ".repeat(MAX_SVG_INPUT_BYTES + 16);
        let big_svg = format!(
            r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">{}<rect width="10" height="10"/></svg>"#,
            padding
        );
        assert!(render_svg_to_png(&big_svg, 100, 100, false).is_err());
    }
}
