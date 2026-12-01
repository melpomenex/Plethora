### Added

- **Learning Analytics workspace** — a unified learning activity ledger records reviews, guided sessions, and study time across all surfaces, with modality-aware active-learning-time accounting and durable guided-session persistence. A comprehensive analytics backend (aggregates, schema, repository layer) powers a redesigned Analytics dashboard with session history, insights panels, a filter bar, metric tooltips, and a privacy-respecting export panel.
- **Diagnostics system** — unified diagnostics infrastructure with a frontend client and monitoring, instrumentation of media and learning subsystems, and a new Diagnostics settings tab and dashboard (incident history, performance dashboards). Ships with developer and user guides.
- **Theme Studio** — replaces the legacy customizer with a full studio for building and editing themes.
- **Theme Gallery upgrade** — collections and portable theme packages: export and share complete themes.
- **Semantic theme engine v2** — new schema and token resolution, dynamic adaptive themes with a modifier engine, and a layered scene animation runtime.
- **Knowledge Universe theme** — a data-driven theme visualizing your library.
- **Immersive and productivity theme collections** — bundled artwork, performance governor presets, and ambient soundscapes.
- **Smart Feeds** — launch scroll mode directly from smart feeds, and choose 1-day or 3-day freshness windows.
- **Assistant** — quote Assistant replies as grounded follow-up context, and clear the reader selection when a pinned selection is cleared.
- **Review on mobile** — a mobile extract rating dock, card tools sheet, and TTS playback footer.
- **Pocket TTS** — hardened spoken-word follow and DOM speech extraction.
- **Theme validation** — end-to-end unit, visual, and security tests for the theme system.

### Fixed & Improved

- **Import** — drop decorative chrome images and preserve inline pixel sizing on import; use a surface-container-high background in the Arxiv dialog. 
- **Review** — suspending a card from a session now advances immediately.
- **Android** — prevent a LiteRT startup crash when an incompatible GGUF embedding model is present.
