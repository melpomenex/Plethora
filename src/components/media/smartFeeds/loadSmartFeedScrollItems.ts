import { getSmartFeedArticles } from "../../../api/rss-smart-feeds";
import type { Feed, FeedItem } from "../../../api/rss";

/** Load all included articles, including matches outside the feed's loaded items. */
export async function loadSmartFeedScrollItems(smartFeedId: string, feeds: Feed[]) {
  const feedMap = new Map(feeds.map((feed) => [feed.id, feed]));
  const result: Array<{ feed: Feed; item: FeedItem; index: number }> = [];
  const pageSize = 1000;
  let offset = 0;
  while (true) {
    const page = await getSmartFeedArticles(smartFeedId, {
      bucket: "INCLUDE", group_similar_stories: false, limit: pageSize, offset,
    });
    for (const article of page.articles) {
      const date = article.published_date ?? article.date_added;
      const feed = feedMap.get(article.feed_id) ?? {
        id: article.feed_id, title: article.feed_title, description: "", link: article.url,
        feedUrl: article.url, lastUpdated: date, lastFetched: date, updateInterval: 60,
        subscribeDate: date, items: [], unreadCount: 0,
      };
      const index = feed.items.findIndex((item) => item.id === article.article_id);
      const liveItem = feed.items[index];
      const item: FeedItem = liveItem ? {
        ...liveItem, read: article.is_read || liveItem.read,
        fullContent: liveItem.fullContent ?? article.full_content ?? undefined,
      } : {
        id: article.article_id, feedId: article.feed_id, title: article.title, link: article.url,
        description: article.summary ?? article.content ?? "", content: article.content ?? article.summary ?? "",
        fullContent: article.full_content ?? undefined, pubDate: date, author: article.author ?? undefined,
        categories: article.categories, read: article.is_read, favorite: false, guid: article.guid ?? undefined,
      };
      result.push({ feed, item, index });
    }
    offset += page.articles.length;
    if (page.articles.length === 0 || offset >= page.total_in_bucket) break;
  }
  return result;
}
