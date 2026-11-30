#!/usr/bin/env node
/**
 * Generates original, lightweight SVG static poster/backdrop assets for
 * Plethora's immersive and dynamic themes in public/theme-assets/.
 * Zero external dependencies, zero watermarks, 100% offline.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const outDir = join(process.cwd(), "public", "theme-assets", "immersive");
mkdirSync(outDir, { recursive: true });

const assets = {
  "dark-academia.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#14110E"/><stop offset="100%" stop-color="#241C16"/></linearGradient>
    <radialGradient id="candle" cx="25%" cy="72%" r="48%"><stop offset="0%" stop-color="#C3A36B" stop-opacity="0.28"/><stop offset="100%" stop-color="#191612" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#bg)"/>
  <path d="M250 500 V240 A90 90 0 0 1 430 240 V500 Z M710 500 V240 A90 90 0 0 1 890 240 V500 Z M1170 500 V240 A90 90 0 0 1 1350 240 V500 Z" fill="#22252A" opacity="0.65"/>
  <rect width="1600" height="900" fill="url(#candle)"/>
</svg>`,

  "neural-terminal.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">
  <rect width="1600" height="900" fill="#080C10"/>
  <g stroke="#14221D" stroke-width="1.5">
    <line x1="220" y1="220" x2="560" y2="340"/><line x1="560" y1="340" x2="980" y2="210"/>
    <line x1="560" y1="340" x2="820" y2="620"/><line x1="980" y1="210" x2="1340" y2="480"/>
    <line x1="820" y1="620" x2="1340" y2="480"/>
  </g>
  <g fill="#00E676" opacity="0.55">
    <circle cx="220" cy="220" r="5"/><circle cx="560" cy="340" r="7"/><circle cx="980" cy="210" r="6"/><circle cx="820" cy="620" r="5"/><circle cx="1340" cy="480" r="6"/>
  </g>
</svg>`,

  "liquid-glass.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">
  <defs>
    <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#17172C"/><stop offset="50%" stop-color="#2D2F56"/><stop offset="100%" stop-color="#17172C"/></linearGradient>
    <radialGradient id="b1" cx="30%" cy="35%" r="35%"><stop offset="0%" stop-color="#8389D9" stop-opacity="0.32"/><stop offset="100%" stop-color="#17172C" stop-opacity="0"/></radialGradient>
    <radialGradient id="b2" cx="72%" cy="66%" r="38%"><stop offset="0%" stop-color="#CDA5E9" stop-opacity="0.26"/><stop offset="100%" stop-color="#17172C" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#lg)"/>
  <rect width="1600" height="900" fill="url(#b1)"/>
  <rect width="1600" height="900" fill="url(#b2)"/>
</svg>`,

  "zen-garden.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">
  <rect width="1600" height="900" fill="#25362D"/>
  <path d="M0 620 Q420 400 840 560 T1600 580 V900 H0 Z" fill="#526B57" opacity="0.45"/>
  <ellipse cx="1160" cy="740" rx="140" ry="40" fill="none" stroke="#91A58B" stroke-opacity="0.35" stroke-width="2"/>
</svg>`,

  "infinite-architecture.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">
  <rect width="1600" height="900" fill="#111111"/>
  <g fill="none" stroke="#BDBDBD" stroke-opacity="0.24" stroke-width="2">
    <polygon points="800,190 1040,610 560,610"/>
    <polygon points="800,260 980,570 620,570"/>
    <polygon points="800,330 920,530 680,530"/>
  </g>
</svg>`,

  "event-horizon.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">
  <defs>
    <radialGradient id="neb" cx="50%" cy="48%" r="52%"><stop offset="0%" stop-color="#C05B92" stop-opacity="0.28"/><stop offset="45%" stop-color="#623C91" stop-opacity="0.18"/><stop offset="100%" stop-color="#080813" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="1600" height="900" fill="#080813"/>
  <rect width="1600" height="900" fill="url(#neb)"/>
  <ellipse cx="800" cy="432" rx="190" ry="54" fill="none" stroke="#F4BD85" stroke-opacity="0.45" stroke-width="3" transform="rotate(-11 800 432)"/>
  <circle cx="800" cy="432" r="62" fill="#04040A"/>
</svg>`,

  "retro-futurism.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">
  <rect width="1600" height="900" fill="#302A23"/>
  <rect x="112" y="144" width="1376" height="594" rx="20" fill="#3E342A" stroke="#75523A" stroke-width="4"/>
  <rect x="180" y="192" width="358" height="310" rx="10" fill="#0F1612" stroke="#8C6849" stroke-width="3"/>
  <rect x="580" y="180" width="440" height="328" rx="10" fill="#0F1612" stroke="#8C6849" stroke-width="3"/>
  <rect x="1062" y="192" width="358" height="154" rx="10" fill="#0F1612" stroke="#8C6849" stroke-width="3"/>
  <rect x="1062" y="366" width="358" height="142" rx="10" fill="#0F1612" stroke="#8C6849" stroke-width="3"/>
  <path d="M196 348 Q280 260 360 348 T522 348" fill="none" stroke="#D77832" stroke-width="3"/>
</svg>`,

  "obsidian.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">
  <rect width="1600" height="900" fill="#090909"/>
  <path d="M0 240 C520 180 1040 340 1600 210 M0 560 C540 500 1060 660 1600 520" fill="none" stroke="#C6A66B" stroke-opacity="0.22" stroke-width="2"/>
</svg>`,

  "vaporwave.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">
  <defs><linearGradient id="vs" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#201331"/><stop offset="62%" stop-color="#50317C"/><stop offset="100%" stop-color="#ED5FA6"/></linearGradient></defs>
  <rect width="1600" height="558" fill="url(#vs)"/>
  <rect y="558" width="1600" height="342" fill="#160C24"/>
  <path d="M620 558 A180 180 0 0 1 980 558 Z" fill="#FFBA98" opacity="0.8"/>
</svg>`,

  "abyss.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">
  <defs><linearGradient id="ab" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#052030"/><stop offset="50%" stop-color="#03121C"/><stop offset="100%" stop-color="#01090F"/></linearGradient></defs>
  <rect width="1600" height="900" fill="url(#ab)"/>
  <path d="M790 310 A70 50 0 0 1 930 310 Q860 330 790 310 Z" fill="#35D0D0" fill-opacity="0.45"/>
  <path d="M820 322 Q812 390 824 460 M860 324 Q868 400 854 472 M900 322 Q892 390 904 456" fill="none" stroke="#B3F4EB" stroke-opacity="0.45" stroke-width="2"/>
</svg>`,

  "art-nouveau.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">
  <rect width="1600" height="900" fill="#26372D"/>
  <path d="M120 900 C150 600 90 320 130 80 M1480 900 C1450 600 1510 320 1470 80" fill="none" stroke="#B6A46D" stroke-opacity="0.4" stroke-width="3"/>
</svg>`,

  "fractal-consciousness.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">
  <rect width="1600" height="900" fill="#170C2D"/>
  <g fill="none" stroke-opacity="0.35" stroke-width="2">
    <circle cx="800" cy="450" r="220" stroke="#E74799"/>
    <circle cx="800" cy="335" r="105" stroke="#F6BA53"/>
    <circle cx="700" cy="508" r="105" stroke="#4DE2BE"/>
    <circle cx="900" cy="508" r="105" stroke="#6638AC"/>
  </g>
</svg>`,

  "living-forest.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">
  <rect width="1600" height="900" fill="#1D352B"/>
  <g fill="#0C1813" opacity="0.6">
    <rect x="120" width="40" height="900"/><rect x="340" width="44" height="900"/><rect x="1100" width="42" height="900"/><rect x="1360" width="38" height="900"/>
  </g>
</svg>`,
};

for (const [name, svg] of Object.entries(assets)) {
  writeFileSync(join(outDir, name), svg, "utf8");
}

writeFileSync(
  join(process.cwd(), "public", "theme-assets", "MANIFEST.json"),
  JSON.stringify(
    {
      generatedBy: "scripts/generate-theme-assets.mjs",
      license: "MIT (Plethora original procedural SVG artwork)",
      assets: Object.keys(assets).map((file) => ({
        file: `/theme-assets/immersive/${file}`,
        origin: "Original procedural SVG generated for Plethora",
        license: "MIT",
      })),
    },
    null,
    2
  ),
  "utf8"
);

console.log(`Generated ${Object.keys(assets).length} SVG theme assets in ${outDir}`);
