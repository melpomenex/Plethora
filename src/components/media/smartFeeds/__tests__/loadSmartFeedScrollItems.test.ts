import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Feed } from "../../../../api/rss";
import { getSmartFeedArticles } from "../../../../api/rss-smart-feeds";
import { loadSmartFeedScrollItems } from "../loadSmartFeedScrollItems";

vi.mock("../../../../api/rss-smart-feeds", () => ({ getSmartFeedArticles: vi.fn() }));
const getArticles = vi.mocked(getSmartFeedArticles);
const article = (id: string) => ({
  article_id: id, feed_id: "feed", feed_title: "Source", url: `https://example.com/${id}`,
  title: id, date_added: "2026-01-01", categories: [], is_read: false,
});
const feed = { id: "feed", title: "Source", items: [{ id: "live", read: false, favorite: true }] } as Feed;

describe("Smart Feed scroll items", () => {
  beforeEach(() => getArticles.mockReset());

  it("loads all included matches without grouping and preserves live item state", async () => {
    getArticles.mockResolvedValueOnce({ articles: [article("live")], total_in_bucket: 2 } as never)
      .mockResolvedValueOnce({ articles: [article("older")], total_in_bucket: 2 } as never);
    const items = await loadSmartFeedScrollItems("smart-1", [feed]);
    expect(getArticles).toHaveBeenNthCalledWith(1, "smart-1", {
      bucket: "INCLUDE", group_similar_stories: false, limit: 1000, offset: 0,
    });
    expect(getArticles).toHaveBeenNthCalledWith(2, "smart-1", expect.objectContaining({ offset: 1 }));
    expect(items.map(({ item }) => item.id)).toEqual(["live", "older"]);
    expect(items[0].item.favorite).toBe(true);
    expect(items[1].item.title).toBe("older");
  });

  it("returns an empty session for a Smart Feed with no matches", async () => {
    getArticles.mockResolvedValueOnce({ articles: [], total_in_bucket: 0 } as never);
    expect(await loadSmartFeedScrollItems("empty", [feed])).toEqual([]);
  });
});
