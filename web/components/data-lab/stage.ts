// What a language card leads with: the furthest stage its data has reached.
// A stage leads once it reaches 1% of what is available; below that its
// share rounds to nothing, so the card gives the count instead, and before
// any work it counts what is ready.

type Counts = { available: number; translated: number; verified: number };

/** What the work is: translating sentences, or signing words and sentences. */
export type Verb = "translated" | "signed";

export type Stage = { headline: string; detail: string };

const n = (v: number) => v.toLocaleString("en-US");
const share = (part: number, whole: number) => (part / whole) * 100;

const UNITS = {
  translated: { one: "sentence", many: "sentences", source: "English civic sentences", task: "translate" },
  signed: {
    one: "word or sentence",
    many: "words and sentences",
    source: "English words and sentences",
    task: "sign",
  },
} as const;

export function stageOf({ available, translated, verified }: Counts, verb: Verb = "translated"): Stage {
  const unit = UNITS[verb];
  const items = (v: number) => `${n(v)} ${v === 1 ? unit.one : unit.many}`;

  if (available === 0) {
    return { headline: `${verb === "signed" ? "Signs" : "Sentences"} on the way`, detail: "Being prepared from open sources" };
  }
  if (share(verified, available) >= 1) {
    return {
      headline: `${Math.round(share(verified, available))}% verified`,
      detail: `${n(translated)} ${verb} · ${n(verified)} checked by a second ${verb === "signed" ? "signer" : "speaker"}`,
    };
  }
  if (share(translated, available) >= 1) {
    return {
      headline: `${Math.round(share(translated, available))}% ${verb}`,
      detail: `${n(translated)} of ${n(available)} · ${verified > 0 ? `${n(verified)} verified so far` : "in review"}`,
    };
  }
  if (translated > 0) {
    return { headline: `${items(translated)} ${verb}`, detail: `of ${n(available)} ready` };
  }
  return { headline: `${items(available)} ready`, detail: `${unit.source}, ready to ${unit.task}` };
}
