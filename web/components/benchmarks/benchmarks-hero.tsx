import { Container } from "@/components/common/container";
import { registryModels } from "@/components/models/registry";
import { Arrow } from "@/components/system/arrow";
import { Eyebrow, LinkButton } from "@/components/system/primitives";
import { Emphasized } from "@/lib/copy/emphasized";
import type { PageCopy } from "@/lib/copy/pages";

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

// The brand's cut-corner buttons, a step larger to sit under the headline.
const BUTTON = "h-10 text-[12.5px]";

function BenchmarksHero({ copy }: { copy: PageCopy<"benchmarks">["civicBenchHero"] }) {
  return (
    // Side by side, the hero fills the screen (zoom undone) and centers its
    // content in what the floating header leaves: it ends 70px down.
    <section className="zoom-viewport relative isolate overflow-x-clip pt-(--header-height) xl:flex xl:min-h-[min(calc(100dvh/var(--viewport-scale)),90rem)] xl:flex-col xl:pt-17.5">
      <Container className="grid gap-16 py-20 xl:flex-1 xl:grid-cols-[31rem_minmax(0,1fr)] xl:items-center xl:gap-0 xl:py-10">
        <div className="relative z-10 flex flex-col items-start xl:pl-6">
          <Eyebrow className="tracking-[0.06em]">{copy.eyebrow}</Eyebrow>
          <h1 className="pt-6 text-[2.5rem] leading-[1.08] tracking-[-0.03em] sm:text-[3.5rem] sm:whitespace-nowrap">
            <Emphasized text={copy.title} />
          </h1>
          <p className="max-w-100 pt-7 text-base text-pretty text-faint">{copy.lede}</p>
          <div className="flex flex-wrap gap-2.75 pt-8">
            <LinkButton href="#civicbench" className={BUTTON}>
              {copy.primaryCta}
              <Arrow direction="right" />
            </LinkButton>
            <LinkButton href="#results" variant="outline" className={BUTTON}>
              {copy.secondaryCta}
            </LinkButton>
          </div>
        </div>

        <div className="relative isolate">
          {/* The warm glow the chart sits in, even across the middle and
              gone by the headline. */}
          <div
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-1/2 -z-10 size-[46rem] -translate-1/2 bg-[radial-gradient(closest-side,rgb(255_211_0/0.07),rgb(255_211_0/0.065)_45%,transparent)]"
          />
          {/* The top label overhangs the chart; the padding counts it when
              centering. */}
          <BenchRadar axes={axes} models={models} className="xl:pt-8.5" />
        </div>
      </Container>
    </section>
  );
}

export { BenchmarksHero };
