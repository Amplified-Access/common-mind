"use client";

import { animate, motion, useInView, useMotionValue, useTransform, type MotionValue } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { useReducedMotion } from "@/lib/use-reduced-motion";
import { cn } from "@/lib/utils";

import { morph, outline, pointAt } from "./radar-geometry";

type BenchAxis = {
  id: string;
  label: string;
  /** Whether results are published; the rest are in development. */
  published: boolean;
};

type BenchModel = {
  slug: string;
  name: string;
  from: string;
  to: string;
  /** Scored in both directions. */
  bothWays: boolean;
  evalSet: string;
  bleu: number;
  /** One score per axis, in order; the published axis holds the chrF++. */
  scores: number[];
};

// How long each model holds, its slide included, and how long the slide takes.
const HOLD_MS = 4200;
const SLIDE_S = 1.3;

const RADIUS = 168;
const RINGS = [20, 40, 60, 80, 100];

// Where each label sits against its corner of the chart: above and below the
// two ends, beside the right-hand corners, and clear of the grid's lines on
// the left. Translation's drops lower, leaving room for the result riding
// along its spoke. Phones show the numbers alone, centred just past each corner.
const LABEL_SPOTS = [
  "-translate-x-1/2 -translate-y-[calc(100%+0.75rem)] sm:-translate-y-[calc(100%+1.5rem)]",
  "translate-x-2 -translate-y-[calc(100%+0.25rem)] sm:translate-x-3 sm:-translate-y-[calc(100%+1rem)]",
  "translate-x-2.5 -translate-y-1/2 sm:translate-x-5.5",
  "translate-x-2 sm:translate-x-1 sm:translate-y-11",
  "translate-y-2 sm:translate-y-6",
  "-translate-x-full translate-y-2 sm:translate-y-6",
  "-translate-x-[calc(100%+0.5rem)] sm:-translate-x-full sm:translate-y-2.5",
  "-translate-x-[calc(100%+0.625rem)] -translate-y-1/2 sm:-translate-x-full sm:-translate-y-[calc(100%+0.25rem)]",
  "-translate-x-[calc(100%+0.5rem)] -translate-y-[calc(100%+0.25rem)] sm:-translate-x-[calc(100%+0.75rem)] sm:-translate-y-[calc(100%+1rem)]",
];

const number = (i: number) => String(i + 1).padStart(2, "0");
const percent = (offset: number) => `${50 + (offset / RADIUS) * 50}%`;

// The hero's chart: the nine CivicBench Africa tasks as spokes, showing one
// model at a time. Every few seconds the outline slides to the next model's
// scores and the figures count along with it. It runs only while on screen,
// and rests while the pointer or keyboard is on it, once a visitor picks a
// model or pauses it, and under reduced motion.
function BenchRadar({ axes, models, className }: { axes: BenchAxis[]; models: BenchModel[]; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.3 });
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [resting, setResting] = useState(false);

  const model = models[index];
  const count = axes.length;
  const measured = axes.findIndex((axis) => axis.published);

  const scores = useMotionValue(models[0].scores);
  const bleu = useMotionValue(models[0].bleu);

  useEffect(() => {
    // From wherever the outline is, so a change part way through a slide
    // carries on smoothly.
    const from = scores.get();
    const fromBleu = bleu.get();
    if (from === model.scores) return;
    const slide = animate(0, 1, {
      duration: reduce ? 0 : SLIDE_S,
      ease: "linear",
      onUpdate: (t) => {
        const next = morph(from, model.scores, t);
        scores.set(next);
        // BLEU counts in step with the chrF++ beside it.
        const span = model.scores[measured] - from[measured];
        const share = span === 0 ? t : (next[measured] - from[measured]) / span;
        bleu.set(fromBleu + (model.bleu - fromBleu) * share);
      },
    });
    return () => slide.stop();
  }, [model, measured, reduce, scores, bleu]);

  const playing = inView && !paused && !resting && !reduce && models.length > 1;
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setIndex((i) => (i + 1) % models.length), HOLD_MS);
    return () => clearTimeout(timer);
  }, [playing, index, models.length]);

  const shape = useTransform(scores, (s) => outline(s, RADIUS));
  const tip = useTransform(scores, (s) => pointAt(measured, count, s[measured], RADIUS));
  const tipX = useTransform(tip, (p) => p.x);
  const tipY = useTransform(tip, (p) => p.y);
  const tipLeft = useTransform(tipX, percent);
  const tipTop = useTransform(tipY, percent);
  const chrfText = useTransform(scores, (s) => s[measured].toFixed(2));
  const bleuText = useTransform(bleu, (b) => b.toFixed(2));

  return (
    <div
      ref={ref}
      className={cn("flex flex-col items-center", className)}
      onPointerEnter={(e) => e.pointerType === "mouse" && setResting(true)}
      onPointerLeave={() => setResting(false)}
      onFocus={(e) => e.target.matches(":focus-visible") && setResting(true)}
      onBlur={() => setResting(false)}
    >
      {/* Sized by the width, and by the screen's height (zoom undone) less
          the header, labels and controls, so the whole chart stays in view. */}
      <div
        role="img"
        aria-label={`Radar chart of the ${count} CivicBench Africa tasks. ${model.name} scores chrF++ ${model.scores[measured].toFixed(2)} and BLEU ${model.bleu.toFixed(2)} on ${axes[measured].label}, ${model.from} ${model.bothWays ? "to and from" : "to"} ${model.to}, ${model.evalSet}. The other tasks are in development and drawn with sample values.`}
        className="relative aspect-square w-[calc(100%-4rem)] max-w-[clamp(17rem,calc(100dvh/var(--viewport-scale)-18rem),21rem)] sm:w-[calc(100%-17rem)]"
      >
        <svg
          aria-hidden
          viewBox={`${-RADIUS} ${-RADIUS} ${RADIUS * 2} ${RADIUS * 2}`}
          fill="none"
          className="absolute inset-0 size-full overflow-visible"
        >
          <g className="stroke-line">
            {RINGS.map((ring) => (
              <path key={ring} d={outline(Array(count).fill(ring), RADIUS)} />
            ))}
            {axes.map((axis, i) => {
              const end = pointAt(i, count, 100, RADIUS);
              return <line key={axis.id} x2={end.x} y2={end.y} />;
            })}
          </g>
          <motion.path
            d={shape}
            strokeWidth={1.25}
            strokeDasharray="4 4"
            className="fill-signal/12 stroke-signal"
          />
          <motion.line x1={0} y1={0} x2={tipX} y2={tipY} strokeWidth={2.5} className="stroke-signal" />
          {axes.map(
            (axis, i) => i !== measured && <SampleDot key={axis.id} index={i} count={count} scores={scores} />,
          )}
          <motion.circle cx={tipX} cy={tipY} r={5.5} className="fill-signal" />
        </svg>

        {axes.map((axis, i) => {
          const corner = pointAt(i, count, 100, RADIUS);
          return (
            <span
              key={axis.id}
              style={{ left: percent(corner.x), top: percent(corner.y) }}
              className={cn(
                "absolute flex gap-3 font-mono text-[10px] leading-none tracking-[0.04em] whitespace-nowrap text-faint uppercase",
                LABEL_SPOTS[i],
              )}
            >
              {number(i)}
              <span className="max-sm:hidden">{axis.label}</span>
            </span>
          );
        })}

        {/* The measured result, riding along beside its dot. On phones it
            hangs below the dot, where there is room for it. */}
        <motion.div
          style={{ left: tipLeft, top: tipTop }}
          className="absolute flex w-36 -translate-x-1/2 translate-y-3 flex-col gap-1.5 rounded-tl-[7px] rounded-br-[7px] border border-signal bg-[#12120b] px-3 py-2.5 font-mono text-[10px] leading-none whitespace-nowrap text-faint sm:translate-x-4 sm:translate-y-0"
        >
          <motion.span
            key={model.slug}
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5 }}
            className="text-foreground"
          >
            {model.name}
          </motion.span>
          <span className="text-[12.5px] font-medium text-signal tabular-nums">
            chrF++ <motion.span>{chrfText}</motion.span>
          </span>
          <span className="flex items-center tabular-nums">
            BLEU&nbsp;<motion.span>{bleuText}</motion.span>&nbsp;·&nbsp;{model.from}
            <DirectionArrow bothWays={model.bothWays} />
            {model.to}
          </span>
        </motion.div>
      </div>

      <div className="mt-9 flex items-center sm:mt-10" role="group" aria-label="Model shown">
        {models.map((m, i) => (
          <button
            key={m.slug}
            type="button"
            aria-label={m.name}
            aria-pressed={i === index}
            title={m.name}
            onClick={() => {
              setIndex(i);
              setPaused(true);
            }}
            className="group flex size-6 cursor-pointer items-center justify-center"
          >
            <span
              className={cn(
                "size-1.5 rounded-full transition-colors duration-500",
                i === index ? "bg-signal" : "bg-white/25 group-hover:bg-white/60",
              )}
            />
          </button>
        ))}
        {!reduce && (
          <button
            type="button"
            aria-label={paused ? "Play" : "Pause"}
            onClick={() => setPaused((p) => !p)}
            className="flex size-6 cursor-pointer items-center justify-center text-faint transition-colors hover:text-foreground"
          >
            <svg aria-hidden viewBox="0 0 10 10" fill="currentColor" className="size-2.5">
              <path d={paused ? "M2 0.5 9 5 2 9.5Z" : "M1.5 1h2.5v8H1.5ZM6 1h2.5v8H6Z"} />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}

// Drawn, as the mono font has no arrows of its own.
function DirectionArrow({ bothWays }: { bothWays: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 12 8" fill="none" stroke="currentColor" className="mx-0.5 h-2 w-3">
      <path d={`M1 4H11M8 1 11 4 8 7${bothWays ? "M4 1 1 4 4 7" : ""}`} />
    </svg>
  );
}

// A hollow dot on a task still in development.
function SampleDot({ index, count, scores }: { index: number; count: number; scores: MotionValue<number[]> }) {
  const cx = useTransform(scores, (s) => pointAt(index, count, s[index], RADIUS).x);
  const cy = useTransform(scores, (s) => pointAt(index, count, s[index], RADIUS).y);
  return <motion.circle cx={cx} cy={cy} r={3.25} strokeWidth={1.25} className="fill-background stroke-[#7d7d78]" />;
}

export { BenchRadar };
export type { BenchAxis, BenchModel };
