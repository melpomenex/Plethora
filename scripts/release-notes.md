### Visual Highlights

<table>
  <tr>
    <td width="50%" valign="top" align="center">
      <a href="https://raw.githubusercontent.com/melpomenex/Plethora/main/docs/release-screenshots/4.0/01-inline-svg-forces.png">
        <img src="https://raw.githubusercontent.com/melpomenex/Plethora/main/docs/release-screenshots/4.0/01-inline-svg-forces.png" width="420" alt="A 30° incline with labeled weight and normal-force arrows in Plethora's Obsidian Noir theme." />
      </a>
      <br />
      <sub><strong>Inline SVG:</strong> Ask why a block accelerates down a ramp and see the forces right in the answer.</sub>
    </td>
    <td width="50%" valign="top" align="center">
      <a href="https://raw.githubusercontent.com/melpomenex/Plethora/main/docs/release-screenshots/4.0/02-inline-svg-aspirin.png">
        <img src="https://raw.githubusercontent.com/melpomenex/Plethora/main/docs/release-screenshots/4.0/02-inline-svg-aspirin.png" width="420" alt="Plethora Ask displays the aspirin structure, formula C₉H₈O₄, and PubChem CID 2244." />
      </a>
      <br />
      <sub><strong>Molecular structure:</strong> View aspirin’s structural formula inline, with its PubChem reference.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top" align="center">
      <a href="https://raw.githubusercontent.com/melpomenex/Plethora/main/docs/release-screenshots/4.0/03-rotate-enantiomers.gif">
        <img src="https://raw.githubusercontent.com/melpomenex/Plethora/main/docs/release-screenshots/4.0/03-rotate-enantiomers.gif" width="420" alt="A looping Plethora 3D viewer recording showing one labeled tetrahedral molecule rotating beside its stationary mirror image." />
      </a>
      <br />
      <sub><strong>Interactive 3D:</strong> Rotate one mirror-image molecule while the other stays put. Can you line up all four groups?</sub>
    </td>
    <td width="50%" valign="top" align="center">
      <a href="https://raw.githubusercontent.com/melpomenex/Plethora/main/docs/release-screenshots/4.0/04-explain-figure.png">
        <img src="https://raw.githubusercontent.com/melpomenex/Plethora/main/docs/release-screenshots/4.0/04-explain-figure.png" width="420" alt="Plethora's Explain figure dialog annotates a brain schematic and displays a numbered interpretation beside it." />
      </a>
      <br />
      <sub><strong>Explain a figure:</strong> Select a diagram in an EPUB and get a guided explanation with numbered arrows pointing directly to the relevant visual elements. Save the annotated explanation as a visual artifact.</sub>
    </td>
  </tr>
</table>

### Added

- **Ask workspace** — Document Q&A is now Ask, connecting library-grounded answers and citations with the reader, Assistant, and Study Plans.
- **Inline SVG diagrams & readable math** — render inline study diagrams and formatted math directly in answers, with expand, zoom, export, and safe SVG validation.
- **Verified molecular structures** — render PubChem-backed structural formulas inline as SVG alongside their molecular formula and PubChem reference.
- **Interactive 3D scenes** — explore 3D scenes on demand with labels, rotation, independent controls, and bounded scientific review and repair. The JSON builder plan remains explicitly opt-in for comparison.
- **Explain & practice selected material** — explain original figure selections with numbered annotations and visualize or practice highlighted passages directly from PDF and EPUB readers.
- **Adaptive visual Study Plans** — source-grounded study plans with starting-point checks, pinned evidence, guided feedback, independent variations, prerequisite practice, mixed review, side questions, goal-based entry, and reusable reasoning.
- **Reading continuation separated from recall grading** — replace document ratings with Continue later, Skip for now, Done reading, date selection, Undo, Schedule integration, and reader shortcuts, while preserving position across PDF and EPUB and keeping recall grades for cards and extracts.
- **Goal-aware queue ranking & local rerankers** — optional, permission-scoped excerpt context for queue ranking plus verified local Vega and Qwen reranker setup with GPU preference and CPU guidance, while retaining Strict Manual ordering.
- **YouTube transcripts (InnerTube + local captions)** — restore on-device YouTube InnerTube transcript fetching (updated to `ANDROID_VR 1.65.10` with `IOS 20.10.4` fallback) alongside local caption file import while preserving saved captions and skipping empty timed cues.
- **Subscription AI providers** — support configured subscription provider routing with provider/model inheritance, bounded context, consent handling, and quota UX.
- **Offline Linux reasoning dictation** — on-device reasoning dictation on Linux, alongside local Kokoro narration improvements.

### Fixed & Improved

- **SVG diagram security & dark-mode legibility** — reject unsafe SVG presentation styles, keep diagrams readable in dark themes, and center expanded SVGs with wheel and pinch zoom.
- **Verified model downloads** — verify downloaded models before replacing installed copies.
- **PDF & EPUB selection and repaint** — keep text selection working in wrapped text beside figures, stabilize passage selection and tab repaint, and refine EPUB selection, reader menus, mobile layouts, and audiobook playback/resume.
- **AI routing, vision, and streaming** — route vision input and local model requests correctly, improve stream completion, and stop rewriting Assistant conversation history on every keystroke.
- **Diagnostics startup notices** — only surface confirmed fatal startup notices.
- **Article image preservation** — preserve real article images while dropping empty viewer placeholders.
- **Accountless web/PWA reading** — improved offline startup, capture, and local storage compatibility without first-party cloud wiring.
- **Linux Cactus shutdown safety** — preserve Cactus callbacks during shutdown.
