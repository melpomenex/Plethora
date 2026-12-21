import { it, expect, vi } from "vitest";
import { runAssistantTurn } from "../orchestrator";
const svg =
  'Here\n```plethora-svg\n<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="25" fill="red"/></svg>\n```';
const spatial = 'Cell\n```plethora-3d\n{"template":"crystal"}\n```';
it.each([
  ["Draw an SVG circle", svg, "plethora-svg"],
  ["Show a 3D BCC crystal", spatial, '"type":1'],
  ["No visuals", svg, "Here"],
])("gates a local assistant turn for %s", async (userQuestion, content, expected) => {
  const preview = vi.fn();
  const result = await runAssistantTurn({
    scope: "chat",
    userQuestion,
    provider: "ollama",
    baseUrl: "http://localhost:11434",
    model: "local",
    onPreview: preview,
    chatExecutor: async ({ onChunk }) => {
      onChunk?.(content);
      return { content };
    },
  });
  expect(preview.mock.calls.flat().join("")).not.toContain("plethora-");
  expect(result.answer).toContain(expected);
  expect(result.turnDiagnostics?.visual?.delivery).toBe(
    userQuestion === "No visuals" ? "text" : "first"
  );
  expect(JSON.stringify(result.turnDiagnostics?.visual)).not.toContain("plethora-");
  if (userQuestion === "No visuals") expect(result.answer).not.toContain("plethora-");
});
