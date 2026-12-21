import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AssistantResponseContent } from "../../common/AssistantResponseContent";

describe("Universal Inline Diagram Presentation Across Surfaces", () => {
  it("renders multiple inline diagrams between paragraphs (scene graph + arbitrary SVG)", () => {
    const content = [
      "First, consider the CPU cache hierarchy:",
      "```plethora-diagram",
      JSON.stringify({
        kind: "scene",
        title: "CPU Cache Hierarchy",
        objects: [
          { id: "core", type: "rectangle", label: "CPU Core" },
          { id: "l1", type: "roundedRect", label: "L1 Cache", position: { rightOf: "core", gap: 40 } },
        ],
        connections: [{ from: "core", to: "l1", label: "1 ns" }],
      }),
      "```",
      "Next, look at an optical interferometer:",
      "```plethora-svg",
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 160"><rect x="20" y="60" width="40" height="40" fill="#dbeafe" stroke="#2563eb"/><line x1="60" y1="80" x2="260" y2="80" stroke="#dc2626" stroke-width="2"/><text x="160" y="40" text-anchor="middle" font-size="13">Laser Path</text></svg>',
      "```",
      "Summary complete.",
    ].join("\n");

    render(<AssistantResponseContent content={content} conversationId="conv_test" />);

    expect(screen.getByText(/First, consider the CPU cache hierarchy:/)).toBeInTheDocument();
    expect(screen.getAllByText("CPU Cache Hierarchy").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("L1 Cache").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Laser Path").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole("button", { name: "Expand" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "SVG" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "PNG" })).toHaveLength(2);
  });

  it("shows current and legacy SVG fences inline without a disclosure", () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><circle cx="20" cy="20" r="10" fill="red"/></svg>';
    const content = [
      "A relevant paragraph.", "```plethora-svg show-me", svg, "```",
      "An ordinary diagram.", "```plethora-svg", svg, "```",
      "No usable image here.", "```plethora-svg show-me", "not SVG", "```",
    ].join("\n");
    render(<AssistantResponseContent content={content} />);
    expect(screen.queryByRole("button", { name: "Show me" })).toBeNull();
    expect(screen.getAllByRole("button", { name: "Expand" })).toHaveLength(2);
    expect(screen.getByText(/Diagram unavailable/)).toBeVisible();
  });

  it("offers only a completed, vetted 3D view and leaves prose readable", () => {
    const content = [
      "The cross product points out of the plane.", "```plethora-3d", '{"template":"cross"}', "```",
      "No custom scene.", "```plethora-3d", '{"template":"cross","objects":[]}', "```",
      "No unsupported scene.", "```plethora-3d", '{"template":"unknown"}', "```",
      "No partial scene.", "```plethora-3d", '{"template":"water"}',
    ].join("\n");
    const { container } = render(<AssistantResponseContent content={content} />);
    const cue = screen.getByRole("button", { name: "Show me" });
    expect(cue).toHaveAttribute("aria-expanded", "false");
    expect(cue.closest(".uv-show-me")?.previousElementSibling).toHaveTextContent("points out of the plane");
    expect(screen.getByText("No partial scene.")).toBeVisible();
    expect(container.querySelector("canvas")).toBeNull();
    expect(container.textContent).not.toContain('"template"');
  });

  it("shows a stable placeholder during streaming without rendering broken SVG", () => {
    const partial = [
      "Explaining photosynthesis:",
      "```plethora-svg",
      '<svg xmlns="http://www.w3.org/2000/svg"><circle cx="50"',
    ].join("\n");

    render(<AssistantResponseContent content={partial} status="running" />);

    expect(screen.getByText("Drawing diagram…")).toBeInTheDocument();
  });

  it("preserves text when a diagram payload is malformed and offers retry", () => {
    const broken = [
      "Here is the explanation you need.",
      "```plethora-diagram",
      "{not valid json",
      "```",
    ].join("\n");

    render(<AssistantResponseContent content={broken} status="complete" />);

    expect(screen.getByText(/Here is the explanation you need\./)).toBeInTheDocument();
    expect(
      screen.getByText("Diagram unavailable. See the explanation above or ask to redraw it.")
    ).toBeInTheDocument();
  });
});
