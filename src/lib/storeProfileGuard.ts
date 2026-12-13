/**
 * Store-profile artifact guard (Change A §3.3).
 *
 * When PLETHORA_BUILD_PROFILE=store, the production frontend build MUST fail
 * if dev/test-only artifacts leak into the emitted bundle: dev server URLs,
 * loopback endpoints, or devtools flags. The Vite config wires this into a
 * writeBundle hook; the pure scanner lives here so the invariant is unit
 * tested without running a build.
 */

import { PLETHORA_LEGACY_API_URL } from "../config/apiUrl";

export const FORBIDDEN_STORE_ARTIFACT_PATTERNS: readonly { pattern: RegExp; reason: string }[] = [
  { pattern: /https?:\/\/(localhost|127\.0\.0\.1|\[::1\])/gi, reason: "dev/loopback HTTP endpoint" },
  { pattern: /wss?:\/\/(localhost|127\.0\.0\.1|\[::1\])/gi, reason: "dev/loopback WebSocket endpoint" },
  {
    pattern: new RegExp(PLETHORA_LEGACY_API_URL.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"),
    reason: "obsolete provisional API domain (use api.useplethora.com)",
  },
];

/** Returns a violation list (empty = clean). */
export function scanForForbiddenStoreArtifacts(code: string, fileName = "<bundle>"): string[] {
  const violations: string[] = [];
  for (const { pattern, reason } of FORBIDDEN_STORE_ARTIFACT_PATTERNS) {
    const re = new RegExp(pattern.source, pattern.flags);
    let match: RegExpExecArray | null;
    while ((match = re.exec(code)) !== null) {
      if (reason === "dev/loopback HTTP endpoint" && reviewedLoopback(code, match.index, fileName)) continue;
      const line = code.slice(0, match.index).split("\n").length;
      violations.push(`${fileName}:${line}: ${reason} (${match[0]})`);
      if (match[0].length === 0) re.lastIndex++;
    }
  }
  return violations;
}

// Reviewed contexts only. Bare origins, unknown paths/ports, and direct
// fetches remain violations. Keep the scanner strict outside Rollup output.
function reviewedLoopback(code: string, index: number, file: string): boolean {
  const module = file.match(/^assets\/(.+)-[\w-]{8}\.js$/)?.[1];
  if (!module) return false;
  const prefix = code.slice(Math.max(0, index - 50), index);
  const literal = code.slice(index, index + 100);
  if (/fetch\(\s*["'`]$/.test(prefix)) return false;
  if (/^(?:en|de|fr|ja|zh|es|HandbookSettings)$/.test(module) ||
      (module === "help-bundle" && /(?:endpoint to |e.g., |connect to |default )$/.test(prefix))) {
    return /^http:\/\/(?:127\.0\.0\.1|localhost):(?:\{port\}|3001\/sse|52725|8000|8765|8080\/v1(?:\/models)?)(?![\w/:])/.test(literal);
  }
  if (module === "react-vendor") return /^http:\/\/localhost";typeof window/.test(literal);
  if (module === "pwa") return prefix.endsWith('baseUrl||"') && literal.startsWith('http://localhost/"');
  if (module === "audioRuntime") return /^http:\/\/127\.0\.0\.1"\),/.test(literal) && prefix.includes("new URL(");
  if (/^(?:DocumentViewerWrapper|localMediaSource)$/.test(module) && prefix.endsWith('startsWith("')) {
    return literal.startsWith('http://127.0.0.1:"');
  }
  if (module === "help-bundle" && prefix.endsWith('window.location.origin:"')) return literal.startsWith('https://localhost/"');
  // Existing user-selected local AI and Anki endpoints. Do not include any
  // Plethora backend, development server or arbitrary loopback URL here.
  const providers: Record<string, string[]> = {
    "help-bundle": ["11434","11434/v1","8000/v1","52725","8000","8080/v1","8765","42929/v1"],
    layaRuntime: ["8000"], DaqeDecisionModelSettings: ["8000"],
    integrations: ["8765"], IntegrationSettings: ["8765"],
    EmbeddingSettings: ["11434"], AIProviderSettings: ["11434","52725"],
    documentAutoExtract: ["11434/v1","8080/v1"], DocumentsSettings: ["11434/v1","8080/v1"],
    TTSSettings: ["42929/v1"], DocumentViewerWrapper: ["11434"],
  };
  const endpoint = literal.match(/^http:\/\/(?:localhost|127\.0\.0\.1):(\d+(?:\/v1)?)(?:"| or https:\/\/example\.local\/v1")/)?.[1];
  return !!endpoint && Object.hasOwn(providers, module) && providers[module].includes(endpoint);
}
