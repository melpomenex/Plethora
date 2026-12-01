import { bench, describe } from "vitest";
import { sanitizeClientString, sanitizeUrlForDiagnostics } from "./client";

let sink = "";

describe("diagnostics overhead", () => {
  bench("sanitizeClientString standard event", () => {
    sink = sanitizeClientString(
      "media playback_position=91.2 buffered=0.4 backend=webkitgtk",
    );
  });

  bench("sanitizeUrlForDiagnostics", () => {
    sink = sanitizeUrlForDiagnostics(
      "https://cdn.example.com/stream/segment.ts?token=secret&expires=12345",
    );
  });
});

export { sink };
