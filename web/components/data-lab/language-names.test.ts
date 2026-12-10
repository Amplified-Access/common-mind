import { describe, expect, it } from "vitest";

import { languageHeading, languageName } from "./language-names";
import type { Language } from "./types";

const language = (over: Partial<Language>): Language => ({
  code: "sw",
  name: "Swahili",
  native_name: "Kiswahili",
  role: "target",
  script: "Latn",
  extra_characters: [],
  modality: "spoken",
  ...over,
});

describe("language names", () => {
  it("names a sign language by its abbreviation", () => {
    const usl = language({ code: "ugn", name: "Uganda Sign Language", native_name: "Uganda Sign Language", modality: "signed" });
    expect(languageName(usl, "ugn")).toBe("USL");
    expect(languageHeading(usl, "ugn")).toBe("USL");
  });

  it("names a spoken language in English in text and in itself in headings", () => {
    expect(languageName(language({}), "sw")).toBe("Swahili");
    expect(languageHeading(language({}), "sw")).toBe("Kiswahili");
  });

  it("falls back to the full name, then the code", () => {
    const unknownSign = language({ code: "xxx", name: "Some Sign Language", modality: "signed" });
    expect(languageName(unknownSign, "xxx")).toBe("Some Sign Language");
    expect(languageName(undefined, "ugn")).toBe("ugn");
  });
});
