import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { fetchTranslator } from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("adminGet", () => {
  it("reports the backend unavailable when the timeout fires while the body is still arriving", async () => {
    // Headers arrive in time; the body stream is then aborted by AbortSignal.timeout.
    const body = new ReadableStream({
      start(controller) {
        controller.error(new DOMException("The operation was aborted due to timeout", "TimeoutError"));
      },
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body, { status: 200 })));

    await expect(fetchTranslator("pw", 35)).resolves.toEqual({ status: "unavailable" });
  });
});
