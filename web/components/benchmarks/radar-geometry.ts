// The geometry of the hero's radar chart: spokes fan out clockwise from the
// top, one per task, and a score of 0 to 100 is the distance along one.

export type Point = { x: number; y: number };

/** Where a score sits on spoke `index` of `count`, from a centre at 0,0. */
export function pointAt(index: number, count: number, score: number, radius: number): Point {
  const angle = (index / count) * 2 * Math.PI - Math.PI / 2;
  const distance = (score / 100) * radius;
  // Rounded so the server and the browser print the same path.
  return {
    x: Number((Math.cos(angle) * distance).toFixed(2)),
    y: Number((Math.sin(angle) * distance).toFixed(2)),
  };
}

/** The closed outline through every score. */
export function outline(scores: number[], radius: number): string {
  const points = scores.map((score, i) => pointAt(i, scores.length, score, radius));
  return `M${points.map((p) => `${p.x} ${p.y}`).join("L")}Z`;
}

// How much of a change is spent starting the spokes one after another.
const STAGGER = 0.35;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * The scores part way from one set to another, at `progress` 0 to 1. Each
 * spoke sets off just after the one before it, so a change sweeps clockwise
 * around the chart.
 */
export function morph(from: number[], to: number[], progress: number): number[] {
  return to.map((target, i) => {
    const start = (i / to.length) * STAGGER;
    const t = Math.min(1, Math.max(0, (progress - start) / (1 - STAGGER)));
    return from[i] + (target - from[i]) * easeInOut(t);
  });
}
