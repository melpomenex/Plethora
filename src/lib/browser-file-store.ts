/**
 * Global store for browser-selected files.
 *
 * Uses a fresh UUID per staged file (`browser-file://<uuid>/<name>`) so two
 * files with the same filename and different bytes never overwrite each other.
 */

export const browserFileStore = new Map<string, File>();

function randomFileId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Get a file from the browser file store.
 */
export function getBrowserFile(path: string): File | undefined {
  return browserFileStore.get(path);
}

/**
 * Store a file under a unique UUID virtual path and return it.
 */
export function storeBrowserFile(file: File): string {
  const id = randomFileId();
  const virtualPath = `browser-file://${id}/${encodeURIComponent(file.name)}`;
  browserFileStore.set(virtualPath, file);
  return virtualPath;
}

export function deleteBrowserFile(path: string): void {
  browserFileStore.delete(path);
}

export const CHUNK_SIZE_BYTES = 4 * 1024 * 1024; // 4 MiB

export async function readBlobAsArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === "function") {
    return blob.arrayBuffer();
  }
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read blob"));
    reader.readAsArrayBuffer(blob);
  });
}

export async function readBlobAsText(blob: Blob): Promise<string> {
  if (typeof blob.text === "function") {
    return blob.text();
  }
  const buf = await readBlobAsArrayBuffer(blob);
  return new TextDecoder().decode(buf);
}

/**
 * Compute SHA-256 hex digest of a Blob/File.
 */
export async function computeBlobSha256(blob: Blob): Promise<string> {
  const buffer = await readBlobAsArrayBuffer(blob);
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const digest = await crypto.subtle.digest("SHA-256", buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  throw new Error("WebCrypto subtle.digest is required for SHA-256 verification");
}
