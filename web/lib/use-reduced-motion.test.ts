// @vitest-environment jsdom
import { act, createElement } from "react";
import { hydrateRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useReducedMotion } from "./use-reduced-motion";

// Renders something different with reduced motion, like the home page's funnel.
function Probe() {
  return createElement("span", null, useReducedMotion() ? "still" : "moving");
}

function preferReducedMotion(reduce: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduce && query.startsWith("(prefers-reduced-motion"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("useReducedMotion", () => {
  it("hydrates without a mismatch for a visitor with reduced motion, then follows their setting", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement("div");
    // What the server sends: it has no media query, so it renders as if motion is on.
    container.innerHTML = "<span>moving</span>";
    document.body.append(container);
    preferReducedMotion(true);

    const errors: unknown[] = [];
    await act(async () => {
      hydrateRoot(container, createElement(Probe), { onRecoverableError: (e) => errors.push(e) });
    });

    expect(errors).toEqual([]);
    expect(container.textContent).toBe("still");
  });
});
