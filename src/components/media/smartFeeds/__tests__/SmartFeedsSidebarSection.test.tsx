import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { SmartFeedWithStats } from "../../../../api/rss-smart-feeds";
import { SmartFeedsSidebarSection } from "../SmartFeedsSidebarSection";

vi.mock("../../../../lib/i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("../SmartFeedsDecisionModelControl", () => ({ SmartFeedsDecisionModelControl: () => null }));

describe("Smart Feed scroll controls", () => {
  it("launches or opens the context menu for the chosen feed", () => {
    const first = { id: "first", name: "First", is_enabled: true, matched_count: 1, unread_count: 0 } as SmartFeedWithStats;
    const second = { ...first, id: "second", name: "Second" };
    const onScroll = vi.fn();
    const onContextMenu = vi.fn();
    render(<SmartFeedsSidebarSection smartFeeds={[first, second]} progressByFeedId={{}}
      onSelect={vi.fn()} onCreate={vi.fn()} onEdit={vi.fn()} onRefresh={vi.fn()} onDelete={vi.fn()}
      onScroll={onScroll} onContextMenu={onContextMenu} onMenuKeyDown={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "rssReader.scrollMode Second" }));
    expect(onScroll).toHaveBeenCalledWith(second);
    fireEvent.contextMenu(screen.getByRole("button", { name: "First (1)" }));
    expect(onContextMenu).toHaveBeenCalledWith(first, expect.anything());
  });
});
