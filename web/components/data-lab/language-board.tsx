import { FramedCard } from "@/components/system/framed-card";

import { languageName } from "./language-names";
import { PairsBar, PairsLegend } from "./pairs-bar";
import type { Language, LanguageProgress } from "./types";

/** Every target language with its sentence pairs with English, live. */
function LanguageBoard({
  languages,
  progress,
}: {
  languages: Language[];
  progress: Record<string, LanguageProgress>;
}) {
  return (
    <div className="flex flex-col gap-5">
      <PairsLegend />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {languages.map((l) => {
          const p = progress[l.code];
          return (
            <li key={l.code}>
              <FramedCard
                className="h-full"
                panelsClassName="flex h-full flex-col gap-6 bg-[#0b0a07] p-5"
              >
                <div className="flex flex-col gap-1">
                  <span className="text-lg">{l.native_name}</span>
                  <span className="font-mono text-[11px] text-faint">
                    {languageName(l, l.code)}
                  </span>
                </div>
                {l.modality === "signed" ? (
                  <div className="mt-auto flex flex-col gap-3">
                    <span className="font-mono text-[11px] text-faint">English phrases, signed</span>
                    <PairsBar
                      language={languageName(l, l.code)}
                      verb="signed"
                      available={p?.available ?? 0}
                      translated={p?.signed ?? 0}
                      verified={p?.signed_verified ?? 0}
                    />
                  </div>
                ) : (
                  <div className="mt-auto flex flex-col gap-3">
                    <span className="font-mono text-[11px] text-faint">
                      English–{l.name} sentence pairs
                    </span>
                    <PairsBar
                      language={l.name}
                      available={p?.available ?? 0}
                      translated={p?.translated ?? 0}
                      verified={p?.verified ?? 0}
                    />
                    {!!p?.recorded && (
                      <span className="font-mono text-[11px] text-faint tabular-nums">
                        {p.recorded.toLocaleString("en-US")} recorded · {p.recorded_verified.toLocaleString("en-US")}{" "}
                        verified
                      </span>
                    )}
                  </div>
                )}
              </FramedCard>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export { LanguageBoard };
