import { SIGN_LANGUAGE_ABBR } from "@/lib/sign/abbreviations";

import type { Language } from "./types";

// How the Data Lab's pages name a language. A sign language goes by the
// abbreviation Deaf signers use (USL, KSL); a spoken one by its English name
// in running text and its own name in headings.

const abbreviation = (l: Language | undefined) =>
  l?.modality === "signed" ? SIGN_LANGUAGE_ABBR[l.code] : undefined;

/** The name in running text: "Sign in USL", "Write in Swahili". */
export const languageName = (l: Language | undefined, code: string) => abbreviation(l) ?? l?.name ?? code;

/** The name in a heading: "Review · USL", "Review · Kiswahili". */
export const languageHeading = (l: Language | undefined, code: string) =>
  abbreviation(l) ?? l?.native_name ?? code;
