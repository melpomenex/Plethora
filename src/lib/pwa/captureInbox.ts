/**
 * Durable Capture Inbox (/save), OS file_handlers, and Local Scan/OCR (/scan).
 *
 * Implements docs/pwa-production/entry.md (Workstream 08).
 */

import { computeBlobSha256 } from "../browser-file-store";
import { createPwaCommandError } from "./errors";

export const SHARE_MAX_FILES = 8;
export const SHARE_MAX_COMBINED_BYTES = 24 * 1024 * 1024; // 24 MiB
export const SHARE_MAX_TEXT_BYTES = 64 * 1024; // 64 KiB
export const SHARE_MAX_URL_LENGTH = 2048;
export const INBOX_DEDUP_WINDOW_MS = 10 * 60 * 1000;
export const INBOX_EXPIRY_MS = 24 * 60 * 60 * 1000;

export type InboxItemState = "staged" | "claimed" | "preview" | "committed" | "cancelled" | "retryable";

export interface CaptureInboxItem {
  inboxId: string;
  profileId: string;
  deliveryDigest: string;
  title?: string;
  text?: string;
  url?: string;
  files: Array<{ name: string; mime: string; bytes: number; sha256: string }>;
  state: InboxItemState;
  createdAt: number;
  expiresAt: number;
  committedTargetId?: string;
}

export class CaptureInboxManager {
  private readonly items = new Map<string, CaptureInboxItem>();
  private readonly recentDigests = new Map<string, { inboxId: string; seenAt: number }>();

  async stageSharePayload(
    profileId: string,
    payload: { title?: string; text?: string; url?: string; files?: File[] },
    nowMs = Date.now()
  ): Promise<{ item: CaptureInboxItem; deduplicated: boolean }> {
    const files = payload.files ?? [];
    if (files.length > SHARE_MAX_FILES) {
      throw createPwaCommandError({
        code: "invalid",
        command: "stage_share_target",
        feature: "F32",
        retryable: false,
        messageKey: "pwa.capture.too_many_files",
      });
    }
    const combinedBytes = files.reduce((s, f) => s + f.size, 0);
    if (combinedBytes > SHARE_MAX_COMBINED_BYTES) {
      throw createPwaCommandError({
        code: "invalid",
        command: "stage_share_target",
        feature: "F32",
        retryable: false,
        messageKey: "pwa.capture.payload_too_large",
      });
    }
    if (payload.text && new TextEncoder().encode(payload.text).byteLength > SHARE_MAX_TEXT_BYTES) {
      throw createPwaCommandError({
        code: "invalid",
        command: "stage_share_target",
        feature: "F32",
        retryable: false,
        messageKey: "pwa.capture.text_too_large",
      });
    }
    if (payload.url && payload.url.length > SHARE_MAX_URL_LENGTH) {
      throw createPwaCommandError({
        code: "invalid",
        command: "stage_share_target",
        feature: "F32",
        retryable: false,
        messageKey: "pwa.capture.url_too_long",
      });
    }

    const fileEntries: CaptureInboxItem["files"] = [];
    for (const f of files) {
      fileEntries.push({
        name: f.name,
        mime: f.type || "application/octet-stream",
        bytes: f.size,
        sha256: await computeBlobSha256(f),
      });
    }

    const digestInput = JSON.stringify({
      title: payload.title ?? "",
      text: payload.text ?? "",
      url: payload.url ?? "",
      files: fileEntries.map((f) => f.sha256),
    });
    const deliveryDigest = await computeBlobSha256(new Blob([digestInput]));
    const dedupKey = `${profileId}:${deliveryDigest}`;
    const existingDedup = this.recentDigests.get(dedupKey);
    if (existingDedup && nowMs - existingDedup.seenAt < INBOX_DEDUP_WINDOW_MS) {
      const existingItem = this.items.get(existingDedup.inboxId);
      if (existingItem) {
        return { item: existingItem, deduplicated: true };
      }
    }

    const inboxId = `inbox-${nowMs}-${deliveryDigest.slice(0, 8)}`;
    const item: CaptureInboxItem = {
      inboxId,
      profileId,
      deliveryDigest,
      title: payload.title,
      text: payload.text,
      url: payload.url,
      files: fileEntries,
      state: "staged",
      createdAt: nowMs,
      expiresAt: nowMs + INBOX_EXPIRY_MS,
    };
    this.items.set(inboxId, item);
    this.recentDigests.set(dedupKey, { inboxId, seenAt: nowMs });
    return { item, deduplicated: false };
  }

  commitInboxItem(inboxId: string, profileId: string, targetId: string): CaptureInboxItem {
    const item = this.items.get(inboxId);
    if (!item || item.profileId !== profileId) {
      throw createPwaCommandError({
        code: "invalid",
        command: "commit_inbox_item",
        feature: "F34",
        retryable: false,
        messageKey: "pwa.capture.inbox_item_not_found",
      });
    }
    const updated: CaptureInboxItem = {
      ...item,
      state: "committed",
      committedTargetId: targetId,
    };
    this.items.set(inboxId, updated);
    return updated;
  }

  listForProfile(profileId: string): CaptureInboxItem[] {
    return Array.from(this.items.values()).filter((i) => i.profileId === profileId);
  }
}

export const MAX_SCAN_DECODED_PIXELS = 16_000_000;
export const MAX_SCAN_WORKER_PIXELS = 4_000_000;

export class LocalScanSession {
  private cameraActive = false;
  private retainedCrop: { textDraft: string; width: number; height: number } | null = null;

  async startCamera(requestMedia: () => Promise<boolean>): Promise<{ active: boolean; fallbackPicker: boolean }> {
    try {
      const granted = await requestMedia();
      this.cameraActive = granted;
      return { active: granted, fallbackPicker: !granted };
    } catch {
      this.cameraActive = false;
      return { active: false, fallbackPicker: true };
    }
  }

  stopCamera(): void {
    this.cameraActive = false;
  }

  isCameraActive(): boolean {
    return this.cameraActive;
  }

  acceptLocalCropAndOcr(width: number, height: number, recognizedText: string): { textDraft: string } {
    if (width * height > MAX_SCAN_DECODED_PIXELS) {
      throw createPwaCommandError({
        code: "invalid",
        command: "scan_ocr",
        feature: "F35",
        retryable: false,
        messageKey: "pwa.scan.image_exceeds_16mp",
      });
    }
    this.retainedCrop = { textDraft: recognizedText, width, height };
    return { textDraft: recognizedText };
  }

  editRecognizedText(nextText: string): string {
    if (!this.retainedCrop) {
      this.retainedCrop = { textDraft: nextText, width: 0, height: 0 };
    } else {
      this.retainedCrop = { ...this.retainedCrop, textDraft: nextText };
    }
    return this.retainedCrop.textDraft;
  }
}
