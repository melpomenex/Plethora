import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AssistantResponseContent } from "../AssistantResponseContent";

vi.mock("../../../lib/i18n", () => ({
  useI18n: () => ({ t: (key: string) => key }),
}));

describe("AssistantResponseContent", () => {
  it("keeps thinking collapsed by default and separates it from the answer", () => {
    const { container } = render(
      <AssistantResponseContent content="<think>Reasoning text</think>Final answer" />,
    );
    const disclosure = container.querySelector("details");

    expect(disclosure).not.toBeNull();
    expect(disclosure?.open).toBe(false);
    expect(screen.getByText("assistant.modelThinking")).toBeTruthy();
    expect(screen.getByText("Final answer")).toBeTruthy();
    fireEvent.click(disclosure!.querySelector("summary")!);
    expect(disclosure?.open).toBe(true);
    expect(screen.getByText("Reasoning text")).toBeTruthy();
    expect(container.textContent).not.toContain("<think>");
  });

  it("announces running and interrupted states without opening the disclosure", () => {
    const { rerender } = render(
      <AssistantResponseContent content="<think>Some reasoning" status="running" />,
    );
    expect(screen.getByText("assistant.thinkingInProgress")).toBeTruthy();
    rerender(
      <AssistantResponseContent content="<think>Some reasoning" status="interrupted" />,
    );
    expect(screen.getByText("assistant.thinkingInterrupted")).toBeTruthy();
  });
  it("uses native math for untrusted replies without exposing unsafe LaTeX links", () => {
    const {container} = render(<AssistantResponseContent content={String.raw`The unit is \(\text{m/s}^2\). \(\href{https://example.test}{not a link}\)`}/>);
    const superscript=container.querySelector("math msup");
    expect(superscript?.children[0].textContent).toBe("m/s");
    expect(superscript?.children[1].textContent).toBe("2");
    expect(container.querySelector(".katex-html, a[href], [href]")).toBeNull();
  });
  it("turns video timestamps into seek controls while keeping code inert", () => {
    const seek = vi.fn();
    render(<AssistantResponseContent content="See [14:25] and [1:02:10]. `Example [01:10]`" onTimestampClick={seek} />);
    fireEvent.click(screen.getByRole("button", { name: "Seek to [14:25]" }));
    expect(seek).toHaveBeenCalledWith(865);
    fireEvent.click(screen.getByRole("button", { name: "Seek to [1:02:10]" }));
    expect(seek).toHaveBeenCalledWith(3730);
    expect(screen.queryByRole("button", { name: "Seek to [01:10]" })).toBeNull();
  });

  it("keeps selectable text nodes when a video response rerenders", () => {
    const content = "Select this passage before [14:25].";
    const initialSeek = vi.fn();
    const updatedSeek = vi.fn();
    const { rerender } = render(<AssistantResponseContent content={content} onTimestampClick={initialSeek} />);
    const originalText = screen.getByText(/Select this passage/).firstChild;

    rerender(<AssistantResponseContent content={content} onTimestampClick={updatedSeek} />);

    expect(screen.getByText(/Select this passage/).firstChild).toBe(originalText);
    fireEvent.click(screen.getByRole("button", { name: "Seek to [14:25]" }));
    expect(updatedSeek).toHaveBeenCalledWith(865);
    expect(initialSeek).not.toHaveBeenCalled();
  });

});
