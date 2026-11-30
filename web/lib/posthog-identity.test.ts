import { describe, expect, it } from "vitest";

import { resetOnSignOut } from "./posthog-identity";

describe("resetOnSignOut", () => {
  it("resets after a user this page identified signs out", () => {
    expect(resetOnSignOut("uid-1", "identified")).toBe(true);
  });

  it("resets a signed-in identity PostHog kept from an earlier visit", () => {
    // Fresh page load: nobody identified yet, but PostHog's storage still holds a user.
    expect(resetOnSignOut(null, "identified")).toBe(true);
  });

  it("keeps an anonymous visitor's ID, so they stay one visitor across visits", () => {
    expect(resetOnSignOut(null, "anonymous")).toBe(false);
    expect(resetOnSignOut(null, undefined)).toBe(false);
  });
});
