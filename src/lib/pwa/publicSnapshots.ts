/**
 * Public Snapshots (/lesson/:id, /deck/:id, /study/:id, /trail/:id, /collection/:id).
 *
 * Implements docs/pwa-production/learning.md §11 (Workstream 11).
 * Private by default; explicit rights-confirmed plaintext projection only.
 */

import { computeBlobSha256 } from "../browser-file-store";
import { createPwaCommandError } from "./errors";

export type PublicSnapshotKind = "lesson" | "deck" | "trail" | "study" | "collection";

export interface PublicSnapshotBlock {
  id: string;
  type: "prompt" | "answer" | "explanation" | "diagram";
  text: string;
  attribution?: string;
}

export interface PublicSnapshotPayload {
  schema: 1;
  kind: PublicSnapshotKind;
  title: string;
  authorAlias?: string;
  license: string;
  blocks: PublicSnapshotBlock[];
  assets: Array<{ id: string; mime: string; bytes: number; sha256: string }>;
  version: number;
  expiresAt?: string;
}

const MAX_BLOCKS = 500;
const MAX_JSON_BYTES = 1024 * 1024; // 1 MiB
const MAX_ASSETS_BYTES = 8 * 1024 * 1024; // 8 MiB
const FORBIDDEN_KEYS = new Set([
  "assistantHistory",
  "modelPrompts",
  "privateUrls",
  "learnerState",
  "secrets",
  "syncId",
  "originalDocument",
]);

function checkDepth(val: unknown, depth = 0): void {
  if (depth > 16) {
    throw createPwaCommandError({
      code: "invalid",
      command: "serialize_public_snapshot",
      feature: "F54",
      retryable: false,
      messageKey: "pwa.publish.max_depth_exceeded",
    });
  }
  if (val && typeof val === "object") {
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(k)) {
        throw createPwaCommandError({
          code: "policy",
          command: "serialize_public_snapshot",
          feature: "F54",
          retryable: false,
          messageKey: "pwa.publish.forbidden_private_field",
        });
      }
      checkDepth(v, depth + 1);
    }
  }
}

export function serializePublicSnapshot(
  input: Record<string, unknown>,
  rightsConfirmed: boolean
): PublicSnapshotPayload {
  if (!rightsConfirmed) {
    throw createPwaCommandError({
      code: "denied",
      command: "serialize_public_snapshot",
      feature: "F54",
      retryable: false,
      messageKey: "pwa.publish.rights_confirmation_required",
    });
  }

  checkDepth(input);

  const kind = input.kind as PublicSnapshotKind;
  if (!["lesson", "deck", "trail", "study", "collection"].includes(kind)) {
    throw createPwaCommandError({
      code: "invalid",
      command: "serialize_public_snapshot",
      feature: "F54",
      retryable: false,
      messageKey: "pwa.publish.invalid_kind",
    });
  }

  const rawBlocks = Array.isArray(input.blocks) ? (input.blocks as PublicSnapshotBlock[]) : [];
  if (rawBlocks.length > MAX_BLOCKS) {
    throw createPwaCommandError({
      code: "invalid",
      command: "serialize_public_snapshot",
      feature: "F54",
      retryable: false,
      messageKey: "pwa.publish.too_many_blocks",
    });
  }

  const blocks: PublicSnapshotBlock[] = rawBlocks.map((b, idx) => ({
    id: `pub-blk-${idx + 1}`,
    type: b.type,
    text: String(b.text ?? "").replace(/<script\b[\s\S]*?<\/script>/gi, ""),
    ...(b.attribution ? { attribution: String(b.attribution) } : {}),
  }));

  const rawAssets = Array.isArray(input.assets)
    ? (input.assets as Array<{ id: string; mime: string; bytes: number; sha256: string }>)
    : [];
  const totalAssetBytes = rawAssets.reduce((s, a) => s + (a.bytes || 0), 0);
  if (totalAssetBytes > MAX_ASSETS_BYTES) {
    throw createPwaCommandError({
      code: "invalid",
      command: "serialize_public_snapshot",
      feature: "F54",
      retryable: false,
      messageKey: "pwa.publish.assets_exceed_8mib",
    });
  }

  const payload: PublicSnapshotPayload = {
    schema: 1,
    kind,
    title: String(input.title ?? "").trim(),
    ...(typeof input.authorAlias === "string" && input.authorAlias.trim()
      ? { authorAlias: input.authorAlias.trim() }
      : {}),
    license: String(input.license ?? "All Rights Reserved"),
    blocks,
    assets: rawAssets.map((a, idx) => ({
      id: `pub-asset-${idx + 1}`,
      mime: a.mime,
      bytes: a.bytes,
      sha256: a.sha256,
    })),
    version: Number(input.version ?? 1),
    ...(typeof input.expiresAt === "string" ? { expiresAt: input.expiresAt } : {}),
  };

  if (new TextEncoder().encode(JSON.stringify(payload)).byteLength > MAX_JSON_BYTES) {
    throw createPwaCommandError({
      code: "invalid",
      command: "serialize_public_snapshot",
      feature: "F54",
      retryable: false,
      messageKey: "pwa.publish.json_exceeds_1mib",
    });
  }

  return payload;
}

export class PublicSnapshotRegistry {
  private readonly records = new Map<
    string,
    { tokenHash: string; ownerId: string; payload: PublicSnapshotPayload; revoked: boolean }
  >();
  private readonly localCopies = new Set<string>();

  async publish(
    ownerId: string,
    payload: PublicSnapshotPayload
  ): Promise<{ token: string; tokenHash: string }> {
    const tokenBytes = new Uint8Array(24); // 192-bit unlisted token
    crypto.getRandomValues(tokenBytes);
    const token = Array.from(tokenBytes, (b) => b.toString(16).padStart(2, "0")).join("");
    const tokenHash = await computeBlobSha256(new Blob([token]));
    this.records.set(tokenHash, { tokenHash, ownerId, payload, revoked: false });
    return { token, tokenHash };
  }

  async getPublic(token: string, nowMs = Date.now()): Promise<PublicSnapshotPayload | null> {
    const tokenHash = await computeBlobSha256(new Blob([token]));
    const rec = this.records.get(tokenHash);
    if (!rec || rec.revoked) return null;
    if (rec.payload.expiresAt && Date.parse(rec.payload.expiresAt) <= nowMs) return null;
    return rec.payload;
  }

  async patchVersion(
    token: string,
    callerOwnerId: string,
    nextPayload: PublicSnapshotPayload
  ): Promise<PublicSnapshotPayload> {
    const tokenHash = await computeBlobSha256(new Blob([token]));
    const rec = this.records.get(tokenHash);
    if (!rec || rec.revoked) {
      throw createPwaCommandError({
        code: "invalid",
        command: "patch_publication",
        feature: "F54",
        retryable: false,
        messageKey: "pwa.publish.not_found",
      });
    }
    if (rec.ownerId !== callerOwnerId) {
      throw createPwaCommandError({
        code: "denied",
        command: "patch_publication",
        feature: "F54",
        retryable: false,
        messageKey: "pwa.publish.cross_owner_forbidden",
      });
    }
    rec.payload = { ...nextPayload, version: rec.payload.version + 1 };
    return rec.payload;
  }

  async revoke(token: string, callerOwnerId: string): Promise<boolean> {
    const tokenHash = await computeBlobSha256(new Blob([token]));
    const rec = this.records.get(tokenHash);
    if (!rec || rec.ownerId !== callerOwnerId) return false;
    rec.revoked = true;
    return true;
  }

  copyToLocalProfile(
    ownerScope: string,
    payload: PublicSnapshotPayload
  ): { copied: boolean; localId: string; blocks: PublicSnapshotBlock[] } {
    const dedupKey = `${ownerScope}:${payload.title}:${payload.version}`;
    if (this.localCopies.has(dedupKey)) {
      return { copied: false, localId: `local-${dedupKey}`, blocks: [] };
    }
    this.localCopies.add(dedupKey);
    return {
      copied: true,
      localId: `local-${ownerScope}-${payload.version}`,
      blocks: payload.blocks.map((b, i) => ({ ...b, id: `local-blk-${i + 1}` })),
    };
  }
}
