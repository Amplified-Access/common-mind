// Each sign language's short name, as Deaf signers write it, by ISO 639-3
// code. Kept apart from languages.ts so a page can show the names without
// loading the signing lexicon.
export const SIGN_LANGUAGE_ABBR: Readonly<Record<string, string>> = {
  ase: "ASL",
  xki: "KSL",
  ugn: "USL",
};
