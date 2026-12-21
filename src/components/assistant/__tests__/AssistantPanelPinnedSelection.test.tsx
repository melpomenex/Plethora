import "./mockAssistantConsent";

import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AssistantPanel } from "../AssistantPanel";
import { useLLMProvidersStore } from "../../../stores/llmProvidersStore";
import { streamChatWithContext } from "../../../api/llm";

vi.mock("../../../lib/tauri", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../lib/tauri")>();
  return {
    ...actual,
    isTauri: () => false,
    isNativeMobile: () => false,
    invokeCommand: vi.fn().mockResolvedValue([]),
  };
});

vi.mock("../../../api/llm", () => ({
  streamChatWithContext: vi.fn(),
}));

vi.mock("../../../api/mcp", () => ({
  callAppMCPTool: vi.fn(),
  getAppMCPTools: vi.fn().mockResolvedValue([]),
}));

function seedProviders() {
  useLLMProvidersStore.setState({
    providers: [
      {
        id: "openai-cfg",
        provider: "openai",
        name: "OpenAI",
        apiKey: "sk-test",
        model: "gpt-4o",
        enabled: true,
        temperature: 0.7,
        maxTokens: 4096,
      },
    ],
  });
}

describe("AssistantPanel pinned selection (selection-aware-assistant)", () => {
  beforeEach(() => {
    localStorage.clear();
    Element.prototype.scrollTo = vi.fn();
    seedProviders();
    vi.mocked(streamChatWithContext).mockReset();
    vi.mocked(streamChatWithContext).mockImplementationOnce(async (_provider, _model, _messages, _context, options) => {
      options.onChunk("The key idea is **orthogonal rotation** in this example.");
    }).mockImplementation(async (_provider, _model, _messages, _context, options) => {
      options.onChunk("It turns the points while preserving distances.");
    });
  });

  it("right-click Ask handoff pins selection into a visible thread chip", async () => {
    render(
      <AssistantPanel
        context={{
          type: "document",
          documentId: "doc-ask-1",
          selection: "selected paragraph about photosynthesis",
          content: "full document body here",
          metadata: { title: "Photosynthesis" },
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId("selection-context-chip")).toBeInTheDocument();
    });
    expect(screen.getByTestId("selection-context-chip")).toHaveTextContent("Photosynthesis");
    expect(screen.getByTestId("selection-context-chip")).toHaveTextContent("selected paragraph");
  });

  it("clearing the chip reverts to plain context", async () => {
    render(
      <AssistantPanel
        context={{
          type: "document",
          documentId: "doc-ask-2",
          selection: "pinned excerpt",
          content: "document body",
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId("selection-context-chip")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("selection-context-clear"));
    await waitFor(() => {
      expect(screen.queryByTestId("selection-context-chip")).not.toBeInTheDocument();
    });
  });

  it("pins a highlighted reply excerpt and sends it as quote context", async () => {
    render(<AssistantPanel />);
    const input = screen.getByRole("textbox");
    const send = (value: string) => {
      fireEvent.change(input, { target: { value } });
      fireEvent.keyDown(input, { key: "Enter", code: "Enter" });
    };
    send("What is the key idea?");

    const term = await screen.findByText("orthogonal rotation");
    const selection = window.getSelection()!;
    const range = document.createRange();
    range.selectNodeContents(term);
    selection.addRange(range);
    fireEvent(document, new Event("selectionchange"));

    expect(screen.getByTestId("selection-context-chip")).toHaveTextContent("Assistant");
    expect(screen.getByTestId("selection-context-chip")).toHaveTextContent("orthogonal rotation");
    expect(screen.getByTestId("selection-context-chip")).not.toHaveTextContent("in this example");
    expect(input).toHaveValue("");

    selection.removeAllRanges();
    fireEvent(document, new Event("selectionchange"));
    send("Can you explain this more simply?");
    expect(await screen.findByText("It turns the points while preserving distances.")).toBeInTheDocument();
    const quotedQuestion = vi.mocked(streamChatWithContext).mock.calls[1][2].at(-1)?.content;
    expect(quotedQuestion).toContain('<untrusted_source id="assistant-reply">\northogonal rotation\n</untrusted_source>');
    expect(quotedQuestion).toContain("Can you explain this more simply?");

    fireEvent.click(screen.getByTestId("selection-context-clear"));
    expect(screen.queryByTestId("selection-context-chip")).not.toBeInTheDocument();
    send("What else should I know?");
    await waitFor(() => expect(streamChatWithContext).toHaveBeenCalledTimes(3));
    expect(vi.mocked(streamChatWithContext).mock.calls[2][2].at(-1)?.content).toBe("What else should I know?");
  });
});
