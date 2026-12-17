// PLACEHOLDER DATA. CivicBench Africa results are not published yet: these
// values only lay out the page's two radar charts until the evaluation runs.
// The comparison chart is labelled as sample data; the hero's chart says so
// only in its description for screen readers. Replace every score here with
// measured results (and drop the label) when they exist. Translation is the
// exception: it has no sample here, and both charts fill it with each
// model's real chrF++.

/** The nine CivicBench Africa tasks (civicBench in data.ts). */
export type BenchTaskId =
  | "asr"
  | "code-switching"
  | "terminology"
  | "translation"
  | "classification"
  | "ner"
  | "geo"
  | "context"
  | "summarisation";

export type BenchScores = Record<BenchTaskId, number>;

const samples: Record<string, Omit<BenchScores, "translation">> = {
  "luganda-gemma-1b-it": {
    asr: 45,
    "code-switching": 52,
    terminology: 50,
    classification: 62,
    ner: 44,
    geo: 56,
    context: 70,
    summarisation: 48,
  },
  "swahili-gemma-1b-it": {
    asr: 40,
    "code-switching": 46,
    terminology: 58,
    classification: 55,
    ner: 50,
    geo: 42,
    context: 60,
    summarisation: 57,
  },
  "swahili-nllb-1-3b": {
    asr: 20,
    "code-switching": 34,
    terminology: 82,
    classification: 30,
    ner: 28,
    geo: 38,
    context: 35,
    summarisation: 26,
  },
  "swahili-nllb-600m": {
    asr: 18,
    "code-switching": 30,
    terminology: 74,
    classification: 28,
    ner: 24,
    geo: 33,
    context: 32,
    summarisation: 22,
  },
};

/** A model's score on all nine tasks, for the hero's chart. */
export function benchScores(slug: string, chrf: number): BenchScores | undefined {
  const sample = samples[slug];
  return sample && { ...sample, translation: chrf };
}

export const radarAxes = [
  "Speech Recognition",
  "Terminology",
  "Classification",
  "Translation",
  "Context Sensitivity",
] as const;

export type RadarScores = Record<(typeof radarAxes)[number], number>;

/** The five tasks the model comparison chart covers. */
export function radarScores(slug: string, chrf: number): RadarScores | undefined {
  const scores = benchScores(slug, chrf);
  return (
    scores && {
      "Speech Recognition": scores.asr,
      Terminology: scores.terminology,
      Classification: scores.classification,
      Translation: scores.translation,
      "Context Sensitivity": scores.context,
    }
  );
}
