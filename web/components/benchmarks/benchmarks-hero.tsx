import Link from "next/link";

import { Container } from "@/components/common/container";
import { registryModels } from "@/components/models/registry";
import { Arrow } from "@/components/system/arrow";
import { Eyebrow } from "@/components/system/primitives";
import { Emphasized } from "@/lib/copy/emphasized";
import { fill } from "@/lib/copy/fill";
import type { PageCopy } from "@/lib/copy/pages";
import { cn } from "@/lib/utils";

import { BenchRadar, type BenchModel } from "./bench-radar";
import { benchScores } from "./civicbench-preview";
import { civicBench } from "./data";

// The order the chart shows the models in: the strongest result first, then
// alternating families, whose outlines differ most. Any other released model
// follows.
const ORDER = ["swahili-nllb-1-3b", "luganda-gemma-1b-it", "swahili-nllb-600m", "swahili-gemma-1b-it"];
const rank = (slug: string) => (ORDER.includes(slug) ? ORDER.indexOf(slug) : ORDER.length);

const models: BenchModel[] = [...registryModels]
  .sort((a, b) => rank(a.slug) - rank(b.slug))
  .flatMap((m) => {
    const scores = benchScores(m.slug, m.evaluation.chrf);
    if (!scores) return [];
    // "en → sw"; a model that works both ways lists the reverse second.
    const [from, to] = m.directions[0].toUpperCase().split(" → ");
    return [
      {
        slug: m.slug,
        name: m.name,
        from,
        to,
        bothWays: m.directions.length > 1,
        evalSet: m.evaluation.short,
        bleu: m.evaluation.bleu,
        scores: civicBench.map((task) => scores[task.id]),
      },
    ];
  });

const axes = civicBench.map((task) => ({
  id: task.id,
  label: task.short,
  published: task.results !== undefined,
}));

// The buttons' corners, from the mock: rounded at the top left and bottom
// right, square at the others.
const BUTTON =
  "inline-flex h-10 items-center gap-2 rounded-tl-[7px] rounded-br-[7px] px-4.5 font-mono text-[12.5px] whitespace-nowrap transition-colors";

function BenchmarksHero({ copy }: { copy: PageCopy<"benchmarks">["civicBenchHero"] }) {
  const published = axes.filter((axis) => axis.published).length;

  return (
    <section className="zoom-viewport relative isolate overflow-x-clip pt-(--header-height)">
      <Container className="grid gap-16 pt-20 pb-14 xl:grid-cols-[25.75rem_minmax(0,1fr)] xl:gap-0 xl:pt-30 xl:pb-10">
        <div className="relative z-10 flex flex-col items-start xl:pt-3 xl:pl-6">
          <Eyebrow className="tracking-[0.06em]">{copy.eyebrow}</Eyebrow>
          <h1 className="pt-6 text-[2.5rem] leading-[1.08] tracking-[-0.03em] sm:text-[3.5rem] sm:whitespace-nowrap">
            <Emphasized text={copy.title} />
          </h1>
          <p className="max-w-100 pt-7 text-base text-pretty text-faint">{copy.lede}</p>
          <div className="flex flex-wrap gap-x-5 gap-y-3 pt-6 font-mono text-[11px] tracking-[0.06em] whitespace-nowrap uppercase sm:flex-nowrap">
            <span className="inline-flex items-center gap-2">
              <span aria-hidden className="size-2.25 rounded-full bg-signal" />
              {fill(copy.published, { count: String(published) })}
            </span>
            <span className="inline-flex items-center gap-2 text-faint">
              <span aria-hidden className="size-2.25 rounded-full border-[1.5px] border-current" />
              {fill(copy.inDevelopment, { count: String(axes.length - published) })}
            </span>
          </div>
          <div className="flex flex-wrap gap-2.75 pt-6">
            <Link href="#civicbench" className={cn(BUTTON, "bg-signal text-background hover:bg-signal/85")}>
              {copy.primaryCta}
              <Arrow direction="right" />
            </Link>
            <Link href="#results" className={cn(BUTTON, "border border-line-strong hover:border-signal hover:text-signal")}>
              {copy.secondaryCta}
            </Link>
          </div>
        </div>

        <div className="relative isolate">
          {/* The warm glow the chart sits in, even across the middle and
              gone by the headline. */}
          <div
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-1/2 -z-10 size-[58rem] -translate-1/2 bg-[radial-gradient(closest-side,rgb(255_211_0/0.07),rgb(255_211_0/0.065)_45%,transparent)]"
          />
          <BenchRadar axes={axes} models={models} />
        </div>
      </Container>
    </section>
  );
}

export { BenchmarksHero };
