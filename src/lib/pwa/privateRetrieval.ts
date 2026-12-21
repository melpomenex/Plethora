/**
 * Private article, RSS/Atom, and podcast feed retrieval (Workstream 07).
 *
 * Implements docs/pwa-production/retrieval.md.
 * Zero third-party public CORS proxies; direct CORS GET or consented first-party /v1/retrieve.
 */

export type RetrievalKind = "article" | "feed" | "image" | "discovery";

export type RetrievalErrorCode =
  | "blocked_destination"
  | "consent_required"
  | "timeout"
  | "too_large"
  | "invalid_content"
  | "unsupported"
  | "access_denied"
  | "rate_limited"
  | "unavailable";

const PRIVATE_SUFFIXES = [".local", ".internal", ".localhost", ".arpa", ".home", ".lan"];
const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

export function isPrivateOrReservedIp(host: string): boolean {
  const clean = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (clean === "localhost" || clean === "::1" || clean === "::" || clean.startsWith("fe80:") || clean.startsWith("fc") || clean.startsWith("fd")) {
    return true;
  }
  if (clean.startsWith("::ffff:")) {
    return isPrivateOrReservedIp(clean.slice(7));
  }
  const m = IPV4_RE.exec(clean);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

export function validatePublicHttpsUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; code: RetrievalErrorCode; reason: string } {
  if (!rawUrl || typeof rawUrl !== "string" || rawUrl.length > 2048) {
    return { ok: false, code: "blocked_destination", reason: "url_length_invalid" };
  }
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    return { ok: false, code: "blocked_destination", reason: "malformed_url" };
  }
  if (url.protocol !== "https:") {
    return { ok: false, code: "blocked_destination", reason: "https_required" };
  }
  if (url.port && url.port !== "443") {
    return { ok: false, code: "blocked_destination", reason: "non_443_port_blocked" };
  }
  if (url.username || url.password) {
    return { ok: false, code: "blocked_destination", reason: "userinfo_blocked" };
  }
  const host = url.hostname.toLowerCase();
  if (!host || PRIVATE_SUFFIXES.some((s) => host === s.slice(1) || host.endsWith(s)) || isPrivateOrReservedIp(host)) {
    return { ok: false, code: "blocked_destination", reason: "private_destination_blocked" };
  }
  return { ok: true, url };
}

/**
 * Reject XML containing DOCTYPE or ENTITY declarations (XXE defense).
 */
export function validateInertFeedXml(xml: string): { ok: true } | { ok: false; code: RetrievalErrorCode; reason: string } {
  if (!xml || typeof xml !== "string") {
    return { ok: false, code: "invalid_content", reason: "empty_xml" };
  }
  if (/<!DOCTYPE\b/i.test(xml) || /<!ENTITY\b/i.test(xml)) {
    return { ok: false, code: "invalid_content", reason: "xml_dtd_entity_forbidden" };
  }
  return { ok: true };
}

export interface FeedEpisodeCandidate {
  guid?: string;
  enclosureUrl?: string;
  title: string;
  publishedAt?: string;
  played?: boolean;
  positionSec?: number;
}

/**
 * Deduplicate feed episodes by stable GUID, falling back to normalized enclosure URL
 * or dated title, preserving existing played/position state on refresh.
 */
export function reconcileFeedEpisodes<T extends FeedEpisodeCandidate>(
  existing: readonly T[],
  incoming: readonly T[]
): T[] {
  const keyOf = (ep: T): string => {
    if (ep.guid && ep.guid.trim()) return `guid:${ep.guid.trim()}`;
    if (ep.enclosureUrl && ep.enclosureUrl.trim()) return `enc:${ep.enclosureUrl.trim().split("?")[0]}`;
    return `title:${ep.title.trim().toLowerCase()}:${ep.publishedAt ?? ""}`;
  };

  const merged = new Map<string, T>();
  for (const prev of existing) {
    merged.set(keyOf(prev), prev);
  }
  for (const next of incoming) {
    const k = keyOf(next);
    const prev = merged.get(k);
    if (prev) {
      merged.set(k, {
        ...next,
        played: prev.played ?? next.played,
        positionSec: prev.positionSec ?? next.positionSec,
      });
    } else {
      merged.set(k, next);
    }
  }
  return Array.from(merged.values());
}

/**
 * Attempt direct credential-less CORS fetch first; only call first-party /v1/retrieve
 * when the user has explicitly consented. Never discloses URLs to third-party relays.
 */
export async function retrieveWithConsent(
  rawUrl: string,
  kind: RetrievalKind,
  options: {
    consentFirstPartyRelay?: boolean;
    directFetch?: typeof fetch;
    firstPartyFetch?: typeof fetch;
    etag?: string;
  } = {}
): Promise<
  | { ok: true; via: "direct" | "first_party"; body: string; etag?: string; notModified?: boolean }
  | { ok: false; code: RetrievalErrorCode; pasteFallbackAvailable: true; reason: string }
> {
  const validated = validatePublicHttpsUrl(rawUrl);
  if (validated.ok === false) {
    return { ok: false, code: validated.code, pasteFallbackAvailable: true, reason: validated.reason };
  }

  const directFn = options.directFetch ?? (typeof fetch !== "undefined" ? fetch.bind(globalThis) : undefined);
  if (directFn) {
    try {
      const headers: Record<string, string> = {};
      if (options.etag) headers["If-None-Match"] = options.etag;
      const res = await directFn(validated.url.toString(), {
        method: "GET",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        redirect: "error",
        headers,
      });
      if (res.status === 304) {
        return { ok: true, via: "direct", body: "", etag: options.etag, notModified: true };
      }
      if (res.ok) {
        const body = await res.text();
        if (kind === "feed") {
          const xmlCheck = validateInertFeedXml(body);
          if (xmlCheck.ok === false) {
            return { ok: false, code: xmlCheck.code, pasteFallbackAvailable: true, reason: xmlCheck.reason };
          }
        }
        return { ok: true, via: "direct", body, etag: res.headers.get("etag") ?? undefined };
      }
    } catch {
      // Direct CORS failed; require explicit consent before first-party /v1/retrieve
    }
  }

  if (!options.consentFirstPartyRelay) {
    return {
      ok: false,
      code: "consent_required",
      pasteFallbackAvailable: true,
      reason: "direct_cors_blocked_consent_required",
    };
  }

  const firstPartyFn = options.firstPartyFetch ?? (typeof fetch !== "undefined" ? fetch.bind(globalThis) : undefined);
  if (!firstPartyFn) {
    return { ok: false, code: "unavailable", pasteFallbackAvailable: true, reason: "fetch_unavailable" };
  }

  const proxyRes = await firstPartyFn("/v1/retrieve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "omit",
    body: JSON.stringify({ kind, url: validated.url.toString(), validator: options.etag }),
  });
  if (!proxyRes.ok) {
    return {
      ok: false,
      code: proxyRes.status === 429 ? "rate_limited" : "unavailable",
      pasteFallbackAvailable: true,
      reason: `first_party_http_${proxyRes.status}`,
    };
  }
  const data = (await proxyRes.json()) as { body?: string; etag?: string; notModified?: boolean };
  return {
    ok: true,
    via: "first_party",
    body: data.body ?? "",
    etag: data.etag,
    notModified: data.notModified,
  };
}
