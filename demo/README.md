# Demo Content

This directory contains sample content that is automatically imported when a new user launches the application with an empty database.

## Directory Structure

```
demo/
├── apkg/           # Sample Anki deck files (.apkg)
└── books/          # Sample ebook files (.epub, .pdf)
```

Git does **not** ship books or decks. First-run import is a no-op until you add files.

## Adding Demo Content

1. **Anki Decks (.apkg)**: Place .apkg files in the `apkg/` subdirectory.
2. **Ebooks (.epub, .pdf)**: Place ebook files in the `books/` subdirectory.

## Environment Variables

- `DEMO_CONTENT_DIR`: Override the default demo content directory path
- `SKIP_DEMO_IMPORT`: Set to `1` to disable demo content auto-import
