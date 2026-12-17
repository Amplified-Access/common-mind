import { describe, expect, it } from "vitest";

import { morph, pointAt } from "./radar-geometry";

describe("pointAt: a score's place on its spoke", () => {
  it("starts at the top and runs clockwise", () => {
    expect(pointAt(0, 4, 100, 10)).toEqual({ x: 0, y: -10 });
    expect(pointAt(1, 4, 50, 10)).toEqual({ x: 5, y: 0 });
  });
});

describe("morph: one model's scores sliding to the next's", () => {
  const from = [20, 80, 50];
  const to = [60, 10, 50];

  it("leaves from the first set and lands exactly on the second", () => {
    expect(morph(from, to, 0)).toEqual(from);
    expect(morph(from, to, 1)).toEqual(to);
  });

  it("moves earlier spokes ahead of later ones", () => {
    const [first, second] = morph(from, to, 0.4);
    expect((first - 20) / 40).toBeGreaterThan((second - 80) / -70);
  });
});
