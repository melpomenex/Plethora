import { describe, it, expect, vi, beforeEach } from "vitest";
import { fetchYouTubePlaylist } from "../youtube";

const mockInvokeCommand = vi.fn();
const mockIsTauri = vi.fn(() => true);
const mockIsNativeMobile = vi.fn(() => false);
const mockIsYouTubeApiEnabled = vi.fn(() => false);
const mockFetchPlaylistInfo = vi.fn();
const mockFetchVideoDurations = vi.fn();

vi.mock("../../lib/tauri", () => ({
  isTauri: () => mockIsTauri(),
  isNativeMobile: () => mockIsNativeMobile(),
  invokeCommand: (...args: unknown[]) => mockInvokeCommand(...args),
}));

vi.mock("../../lib/youtubeDataApi", () => ({
  isYouTubeApiEnabled: () => mockIsYouTubeApiEnabled(),
  fetchPlaylistInfo: (...args: unknown[]) => mockFetchPlaylistInfo(...args),
  fetchVideoDurations: (...args: unknown[]) => mockFetchVideoDurations(...args),
  parseDuration: (iso: string) => (iso === "PT4M15S" ? 255 : 0),
}));

describe("fetchYouTubePlaylist", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsTauri.mockReturnValue(true);
    mockIsNativeMobile.mockReturnValue(false);
    mockIsYouTubeApiEnabled.mockReturnValue(false);
  });

  it.each([true, false])("never invokes an extractor without Data API access (native %s)", async native => {
    mockIsTauri.mockReturnValue(native);
    expect(await fetchYouTubePlaylist("https://www.youtube.com/playlist?list=PL12345")).toBeNull();
    expect(mockInvokeCommand).not.toHaveBeenCalled();
    expect(mockFetchPlaylistInfo).not.toHaveBeenCalled();
  });

  it("uses the configured YouTube Data API", async () => {
    mockIsYouTubeApiEnabled.mockReturnValue(true);
    mockFetchPlaylistInfo.mockResolvedValueOnce({
      id: "PL12345",
      title: "API Fallback Playlist",
      description: "Loaded from Data API",
      channelTitle: "Test Channel",
      channelId: "UC123",
      thumbnail: "https://example.com/thumb.jpg",
      itemCount: 1,
      videos: [
        {
          id: "item-1",
          videoId: "dQw4w9WgXcQ",
          title: "Fallback Video",
          description: "Video desc",
          thumbnail: "https://example.com/v1.jpg",
          position: 0,
        },
      ],
    });
    mockFetchVideoDurations.mockResolvedValueOnce(new Map([["dQw4w9WgXcQ", "PT4M15S"]]));

    const result = await fetchYouTubePlaylist("PL12345");
    expect(mockFetchPlaylistInfo).toHaveBeenCalledWith("PL12345");
    expect(result).not.toBeNull();
    expect(result?.title).toBe("API Fallback Playlist");
    expect(result?.videos).toHaveLength(1);
    expect(result?.videos[0].id).toBe("dQw4w9WgXcQ");
    expect(result?.videos[0].duration).toBe(255);
  });
});
