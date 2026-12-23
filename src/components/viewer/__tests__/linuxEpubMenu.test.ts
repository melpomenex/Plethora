import { describe, expect, it, vi } from "vitest";
import {
  NATIVE_READER_POINTER_MOVE_EVENT,
  readNativeReaderPointerPoint,
  resolveHoveredImageElement,
} from "../linuxEpubMenu";

describe("linuxEpubMenu image hover helpers", () => {
  it("resolves uppercase HTML IMG, lowercase XHTML img, and wrapped images", () => {
    const img = document.createElement("img");
    expect(resolveHoveredImageElement(img, document)).toBe(img);

    const xhtmlImg = { tagName: "img" } as unknown as EventTarget;
    expect(resolveHoveredImageElement(xhtmlImg, document)).toBe(xhtmlImg);

    const wrap = document.createElement("span");
    wrap.dataset.embeddedImageViewerWrap = "true";
    const wrappedImg = document.createElement("img");
    const affordance = document.createElement("span");
    wrap.appendChild(wrappedImg);
    wrap.appendChild(affordance);
    document.body.appendChild(wrap);
    try {
      expect(resolveHoveredImageElement(affordance, document)).toBe(wrappedImg);
      expect(resolveHoveredImageElement(document.createElement("p"), document)).toBeNull();
    } finally {
      wrap.remove();
    }
  });

  it("checks hit-testing and preserves overlay hover for native pointer events", () => {
    const iframe = document.createElement("iframe");
    const overlay = document.createElement("div");
    overlay.setAttribute("data-image-save-overlay", "true");
    const button = document.createElement("button");
    overlay.appendChild(button);
    document.body.append(iframe, overlay);

    const origElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = vi.fn((x: number, y: number) => {
      if (x === 50 && y === 50) return iframe;
      if (x === 120 && y === 50) return button;
      return document.body;
    });

    try {
      expect(
        readNativeReaderPointerPoint(
          new CustomEvent(NATIVE_READER_POINTER_MOVE_EVENT, { detail: { x: 50, y: 50, inside: true } }),
          iframe,
        ),
      ).toEqual({ x: 50, y: 50, inside: true });

      expect(
        readNativeReaderPointerPoint(
          new CustomEvent(NATIVE_READER_POINTER_MOVE_EVENT, { detail: { x: 120, y: 50, inside: true } }),
          iframe,
        ),
      ).toBeNull();

      expect(
        readNativeReaderPointerPoint(
          new CustomEvent(NATIVE_READER_POINTER_MOVE_EVENT, { detail: { x: 200, y: 200, inside: true } }),
          iframe,
        ),
      ).toEqual({ x: 200, y: 200, inside: false });

      expect(
        readNativeReaderPointerPoint(
          new CustomEvent(NATIVE_READER_POINTER_MOVE_EVENT, { detail: { x: 10, y: 10, inside: false } }),
          iframe,
        ),
      ).toEqual({ x: 10, y: 10, inside: false });
    } finally {
      document.elementFromPoint = origElementFromPoint;
      iframe.remove();
      overlay.remove();
    }
  });
});
