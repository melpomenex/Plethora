import { afterEach, beforeEach, expect, vi } from "vitest";
import { setCloudAiDisclosurePresenter } from "../../../lib/privacy/cloudAiDisclosure";

// Only mocked transports are allowed to handle consented test prompts.
const unexpectedFetch = vi.fn(async () => {
  throw new Error("Unmocked network request during an Assistant test");
});

beforeEach(() => {
  unexpectedFetch.mockClear();
  vi.stubGlobal("fetch", async (request: RequestInfo | URL) => {
    const url = new URL(request instanceof Request ? request.url : String(request), location.href);
    if (url.origin === location.origin && url.pathname.startsWith("/sounds/")) {
      return new Response(null, { status: 204 });
    }
    return unexpectedFetch();
  });
  setCloudAiDisclosurePresenter(async () => true);
});

afterEach(() => {
  setCloudAiDisclosurePresenter(null);
  vi.unstubAllGlobals();
  expect(unexpectedFetch).not.toHaveBeenCalled();
});
