import { describe, expect, it } from "vitest";

import { stageOf } from "./stage";

describe("stageOf", () => {
  it("counts what is ready while nothing is translated", () => {
    expect(stageOf({ available: 10368, translated: 0, verified: 0 })).toEqual({
      headline: "10,368 sentences ready",
      detail: "English civic sentences, ready to translate",
    });
  });

  it("counts translations while they are under 1%", () => {
    expect(stageOf({ available: 10368, translated: 42, verified: 0 })).toEqual({
      headline: "42 sentences translated",
      detail: "of 10,368 ready",
    });
  });

  it("gives the share translated, and verified so far, once it reaches 1%", () => {
    expect(stageOf({ available: 10368, translated: 9331, verified: 12 })).toEqual({
      headline: "90% translated",
      detail: "9,331 of 10,368 · 12 verified so far",
    });
  });

  it("says translations are in review while none are verified", () => {
    expect(stageOf({ available: 10368, translated: 9331, verified: 0 })).toEqual({
      headline: "90% translated",
      detail: "9,331 of 10,368 · in review",
    });
  });

  it("gives the share verified once it reaches 1%", () => {
    expect(stageOf({ available: 10368, translated: 9331, verified: 3629 })).toEqual({
      headline: "35% verified",
      detail: "9,331 translated · 3,629 checked by a second speaker",
    });
  });

  it("says sentences are on the way when none are loaded", () => {
    expect(stageOf({ available: 0, translated: 0, verified: 0 })).toEqual({
      headline: "Sentences on the way",
      detail: "Being prepared from open sources",
    });
  });

  it("speaks of signing for a sign language", () => {
    expect(stageOf({ available: 500, translated: 0, verified: 0 }, "signed")).toEqual({
      headline: "500 phrases ready",
      detail: "English phrases, ready to sign",
    });
    expect(stageOf({ available: 500, translated: 3, verified: 0 }, "signed")).toEqual({
      headline: "3 phrases signed",
      detail: "of 500 ready",
    });
    expect(stageOf({ available: 500, translated: 100, verified: 0 }, "signed").headline).toBe("20% signed");
    expect(stageOf({ available: 500, translated: 1, verified: 0 }, "signed").headline).toBe("1 phrase signed");
    expect(stageOf({ available: 0, translated: 0, verified: 0 }, "signed").headline).toBe("Phrases on the way");
  });

  it("uses the singular for one", () => {
    expect(stageOf({ available: 10368, translated: 1, verified: 0 }).headline).toBe("1 sentence translated");
  });
});
