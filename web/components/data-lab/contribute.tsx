"use client";

import Link from "next/link";
import posthog from "posthog-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { civicCategories } from "@/components/civic/data";
import { FramedCard } from "@/components/system/framed-card";
import { Eyebrow } from "@/components/system/primitives";
import { Segmented } from "@/components/system/segmented";
import { cn } from "@/lib/utils";

import { ApiError, dataLabApi, uploadRecording, uploadTo } from "./api";
import { useAuth } from "./auth-provider";
import { BackLink } from "./back-link";
import { CharacterPalette } from "./character-palette";
import { videoConsentPoints, voiceConsentPoints } from "./consent";
import { languageHeading, languageName } from "./language-names";
import { SignRecorder, type SignTake } from "./sign-recorder";
import { primaryButton, quietButton } from "./styles";
import type { Language, Modality, Task } from "./types";
import { useVolunteer } from "./use-volunteer";
import { canRecordAudio, type Recording, VoiceRecorder } from "./voice-recorder";

const MAX_CHARS = 2000;

// Writing and speaking share one form height, so switching between them (or
// loading the next task) doesn't move the page. The text box takes whatever
// the form doesn't need.
const FORM_HEIGHT = "h-104";

const categoryLabel = (id: string) => civicCategories.find((c) => c.id === id)?.label ?? id;

// What each recording modality asks the volunteer to agree to first.
const consentFor = {
  audio: {
    intro: "Recording your voice adds to what you agreed to when you joined.",
    points: voiceConsentPoints,
    accept: "I agree, start recording",
  },
  video: {
    intro: "Signing on camera adds to what you agreed to when you joined.",
    points: videoConsentPoints,
    accept: "I agree, start signing",
  },
} as const;

/** Uploads a signed take and its landmarks, then submits it for review. */
async function submitSign(token: string, task: Task, language: string, take: SignTake) {
  const upload = await dataLabApi.startRecording(token, {
    item_id: task.item_id,
    language,
    content_type: take.type,
  });
  await uploadTo(upload.upload_url, upload.content_type, take.video);
  let landmarksKey: string | undefined;
  if (take.landmarks && upload.landmarks_upload_url && upload.landmarks_content_type) {
    // The landmarks are optional: if they don't upload, the video still goes.
    try {
      await uploadTo(upload.landmarks_upload_url, upload.landmarks_content_type, take.landmarks);
      landmarksKey = upload.landmarks_key;
    } catch {
      landmarksKey = undefined;
    }
  }
  await dataLabApi.contribute(token, {
    item_id: task.item_id,
    language,
    modality: "video",
    text: "",
    video_key: upload.key,
    landmarks_key: landmarksKey,
    pasted: false,
  });
}

type View =
  | { status: "loading" }
  | { status: "task"; task: Task }
  | { status: "empty" }
  | { status: "blocked"; message: string };

function Contribute({ language }: { language: string }) {
  const { user, getToken } = useAuth();
  const { state: volunteer, refresh: refreshVolunteer } = useVolunteer();
  // null until loaded: a sign language's tasks wait for it, since they're signed.
  const [languages, setLanguages] = useState<Language[] | null>(null);
  // Speaking is offered when the server stores recordings and the browser can record.
  const [voiceAvailable, setVoiceAvailable] = useState(false);
  const [chosen, setModality] = useState<Modality>("text");
  const [view, setView] = useState<View>({ status: "loading" });
  const [text, setText] = useState("");
  const [pasted, setPasted] = useState(false);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [take, setTake] = useState<SignTake | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(0);
  const editor = useRef<HTMLTextAreaElement>(null);

  const target = languages?.find((l) => l.code === language);
  const nameOf = (code: string) => languages?.find((l) => l.code === code)?.name ?? code;
  // A sign language is signed on camera, and only that.
  const signed = target?.modality === "signed";
  const modality: Modality = signed ? "video" : chosen;
  const consented =
    volunteer.status === "ready" &&
    (modality === "audio"
      ? volunteer.volunteer.voice_consent
      : modality === "video"
        ? volunteer.volunteer.video_consent
        : true);
  // Recording needs its consent first; until then the consent shows instead of a task.
  const askingConsent = modality !== "text" && volunteer.status === "ready" && !consented;
  // Whether recording is allowed isn't known until the profile loads.
  const awaitingProfile = modality !== "text" && volunteer.status === "loading";

  useEffect(() => {
    dataLabApi.languages().then(setLanguages, () => setLanguages([]));
    dataLabApi.features().then(
      ({ voice }) => setVoiceAvailable(voice && canRecordAudio()),
      () => setVoiceAvailable(false),
    );
  }, []);

  const fetchTask = useCallback(async (): Promise<View> => {
    try {
      return { status: "task", task: await dataLabApi.nextTask(await getToken(), language, modality) };
    } catch (err) {
      if (err instanceof ApiError && err.code === "no_tasks") return { status: "empty" };
      return { status: "blocked", message: err instanceof Error ? err.message : "Something went wrong." };
    }
  }, [getToken, language, modality]);

  useEffect(() => {
    if (!user || askingConsent || awaitingProfile || languages === null) return;
    let cancelled = false;
    fetchTask().then((next) => !cancelled && setView(next));
    return () => {
      cancelled = true;
    };
  }, [user, fetchTask, askingConsent, awaitingProfile, languages]);

  const reset = () => {
    setText("");
    setPasted(false);
    setRecording(null);
    setTake(null);
  };

  const switchTo = (next: Modality) => {
    if (next === modality) return;
    reset();
    setView({ status: "loading" });
    setModality(next);
  };

  const next = async () => {
    reset();
    setView({ status: "loading" });
    setView(await fetchTask());
  };

  const acceptConsent = async () => {
    setBusy(true);
    try {
      const token = await getToken();
      await (modality === "video" ? dataLabApi.acceptVideoConsent(token) : dataLabApi.acceptVoiceConsent(token));
      await refreshVolunteer();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const submit = async (task: Task) => {
    setBusy(true);
    try {
      const token = await getToken();
      if (modality === "video") {
        if (!take) return;
        await submitSign(token, task, language, take);
      } else if (modality === "audio") {
        if (!recording) return;
        // The recording goes straight to storage; the contribution names it.
        const upload = await dataLabApi.startRecording(token, {
          item_id: task.item_id,
          language,
          content_type: recording.type,
        });
        await uploadRecording(upload, recording.blob);
        await dataLabApi.contribute(token, {
          item_id: task.item_id,
          language,
          modality,
          text: "",
          audio_key: upload.key,
          pasted: false,
        });
      } else {
        await dataLabApi.contribute(token, { item_id: task.item_id, language, modality, text, pasted });
      }
      if (process.env.NEXT_PUBLIC_POSTHOG_KEY && process.env.NEXT_PUBLIC_POSTHOG_HOST) {
        posthog.capture("data_lab_contribution_submitted", {
          language,
          modality,
          task_type: task.kind,
          task_category: task.category,
          pasted,
        });
      }
      setSubmitted((n) => n + 1);
      await next();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const ready = modality === "video" ? !!take : modality === "audio" ? !!recording : !!text.trim();
  const consent = modality === "text" ? null : consentFor[modality];

  return (
    // A sign language page fills the screen and drops the page header: the
    // task card names the language, and the camera needs the room.
    <div
      data-fullscreen={signed || undefined}
      className={cn("flex flex-col gap-8", signed && "md:min-h-0 md:flex-1")}
    >
      {languages !== null && !signed && (
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-3">
            <BackLink href="/data-lab/workspace" label="Workspace" className="self-start" />
            <h1 className="text-h2">{languageHeading(target, language)}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {submitted > 0 && (
              <span className="font-mono text-xs text-subtle">{submitted} submitted for review this session</span>
            )}
            {voiceAvailable && !signed && (
              <Segmented
                label="Write or speak"
                value={modality}
                onChange={(id) => switchTo(id as Modality)}
                items={[
                  { id: "text", label: "Write" },
                  { id: "audio", label: "Speak" },
                ]}
              />
            )}
          </div>
        </div>
      )}

      {askingConsent && consent ? (
        <FramedCard panelsClassName="flex flex-col gap-6 bg-[#1c1a0e] p-6 sm:p-8">
          <div className="flex flex-col gap-3">
            <Eyebrow>Before you record</Eyebrow>
            <p className="text-lg">{consent.intro}</p>
          </div>
          <ul className="flex max-w-2xl flex-col gap-3 text-sm text-subtle">
            {consent.points.map((point) => (
              <li key={point} className="flex gap-3">
                <span className="mt-2 size-1 shrink-0 rounded-full bg-signal" />
                {point}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={acceptConsent} disabled={busy} className={primaryButton}>
              {consent.accept}
            </button>
            {signed ? (
              <Link href="/data-lab/workspace" className={quietButton}>
                Back to the workspace
              </Link>
            ) : (
              <button type="button" onClick={() => switchTo("text")} disabled={busy} className={quietButton}>
                Keep writing
              </button>
            )}
          </div>
        </FramedCard>
      ) : (
        <>
          {view.status === "loading" && modality !== "video" && (
            <p className={cn("flex items-center font-mono text-xs text-faint", FORM_HEIGHT)}>
              Loading the next task…
            </p>
          )}

          {view.status === "empty" && (
            <FramedCard panelsClassName="bg-[#1c1a0e] p-6 sm:p-8">
              {modality === "video" ? (
                <>
                  <p className="text-lg">You&apos;ve signed every phrase in {languageName(target, language)} for now.</p>
                  <p className="pt-2 text-sm text-subtle">New words are added regularly. Check back soon.</p>
                </>
              ) : modality === "audio" ? (
                <>
                  <p className="text-lg">
                    No verified translations in {languageName(target, language)} are waiting to be recorded.
                  </p>
                  <p className="pt-2 text-sm text-subtle">
                    Recording opens as translations are verified. Write some meanwhile, or check back soon.
                  </p>
                </>
              ) : (
                <>
                  <p className="text-lg">You&apos;ve done every task in {languageName(target, language)} for now.</p>
                  <p className="pt-2 text-sm text-subtle">New items are added regularly. Check back soon.</p>
                </>
              )}
            </FramedCard>
          )}

          {view.status === "blocked" && (
            <FramedCard panelsClassName="flex flex-col items-start gap-4 bg-[#1c1a0e] p-6 sm:p-8">
              <p className="text-lg">{view.message}</p>
              <Link href="/data-lab" className={primaryButton}>
                Back to the Data Lab
              </Link>
            </FramedCard>
          )}

          {/* Stays mounted while the next task loads, so the camera and the
              hand tracker start once per visit. */}
          {(view.status === "task" || view.status === "loading") && modality === "video" && (
            <FramedCard className="md:min-h-0 md:flex-1" panelsClassName="flex flex-col bg-[#0b0a07]">
              {/* What to sign, across the top; the take and the avatar side
                  by side below, filling the rest of the screen. */}
              <div className="flex min-h-28 shrink-0 flex-col gap-3 bg-[#1c1a0e] px-6 py-5 sm:px-8">
                {view.status === "task" ? (
                  <>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <Eyebrow>Sign in {languageName(target, language)}</Eyebrow>
                      <span className="font-mono text-xs text-faint">{categoryLabel(view.task.category)}</span>
                      {submitted > 0 && (
                        <span className="ml-auto font-mono text-xs text-subtle">
                          {submitted} submitted for review this session
                        </span>
                      )}
                    </div>
                    <p lang={view.task.text_language} className="text-3xl leading-snug text-pretty">
                      {view.task.text}
                    </p>
                    <p className="text-sm text-subtle">
                      {view.task.kind === "word"
                        ? "Sign this word as you would in conversation, then let your hands rest."
                        : "Sign the meaning of this sentence, as you would tell it to someone."}
                    </p>
                  </>
                ) : (
                  <p className="font-mono text-xs text-faint">Loading the next task…</p>
                )}
              </div>

              <form
                className="flex flex-col p-6 sm:px-8 md:min-h-0 md:flex-1 md:py-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (view.status === "task") submit(view.task);
                }}
              >
                <SignRecorder
                  take={take}
                  onChange={setTake}
                  disabled={busy}
                  actions={
                    <>
                      <button
                        type="button"
                        onClick={next}
                        disabled={busy || view.status !== "task"}
                        className={quietButton}
                      >
                        Skip
                      </button>
                      <button
                        type="submit"
                        disabled={busy || !ready || view.status !== "task"}
                        className={cn(primaryButton, "min-w-32")}
                      >
                        {busy ? "Uploading…" : "Submit"}
                      </button>
                    </>
                  }
                />
              </form>
            </FramedCard>
          )}

          {view.status === "task" && modality !== "video" && (
            <FramedCard panelsClassName="grid bg-[#0b0a07] md:grid-cols-2">
              <div className="flex flex-col gap-5 bg-[#1c1a0e] p-6 sm:p-8">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <Eyebrow>
                    {modality === "audio"
                      ? `Read aloud in ${languageName(target, language)}`
                      : view.task.kind === "translate"
                        ? `Translate from ${nameOf(view.task.text_language)}`
                        : `Write in ${languageName(target, language)}`}
                  </Eyebrow>
                  <span className="font-mono text-xs text-faint">{categoryLabel(view.task.category)}</span>
                </div>
                <p lang={view.task.text_language} className="text-2xl leading-snug text-pretty">
                  {view.task.text}
                </p>
                <p className="mt-auto text-sm text-subtle">
                  {modality === "audio"
                    ? "A verified translation. Read it exactly as written, clearly and at a natural pace."
                    : view.task.kind === "write" && "Answer in your own words, as you would say it to a neighbour."}
                </p>
              </div>

              <form
                className={cn("relative flex flex-col gap-4 p-6 sm:p-8", FORM_HEIGHT)}
                onSubmit={(e) => {
                  e.preventDefault();
                  submit(view.task);
                }}
              >
                {modality === "audio" ? (
                  <>
                    {/* Centred on the whole panel, footer included, so the space
                        above and below it balances; clicks pass through the
                        layer to the buttons. */}
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 sm:p-8">
                      <div className="pointer-events-auto w-full">
                        <VoiceRecorder recording={recording} onChange={setRecording} disabled={busy} />
                      </div>
                    </div>
                    <div className="flex-1" />
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs text-faint">{languageName(target, language)}</span>
                      <span className="font-mono text-xs text-faint tabular-nums">
                        {text.length}/{MAX_CHARS}
                      </span>
                    </div>
                    <textarea
                      ref={editor}
                      lang={language}
                      value={text}
                      onChange={(e) => setText(e.target.value.slice(0, MAX_CHARS))}
                      onPaste={() => setPasted(true)}
                      rows={7}
                      autoFocus
                      aria-label={`Your text in ${languageName(target, language)}`}
                      placeholder={view.task.kind === "translate" ? "Write the translation" : "Write your answer"}
                      className="min-h-0 w-full flex-1 resize-none bg-transparent text-xl leading-snug text-foreground outline-none placeholder:text-foreground/25"
                    />
                    <CharacterPalette
                      characters={target?.extra_characters ?? []}
                      editor={editor}
                      value={text}
                      onChange={setText}
                    />
                  </>
                )}
                <div className="relative flex flex-wrap items-center justify-end gap-2 pt-2">
                  <button type="button" onClick={next} disabled={busy} className={quietButton}>
                    Skip
                  </button>
                  <button type="submit" disabled={busy || !ready} className={cn(primaryButton, "min-w-32")}>
                    {busy ? "Submitting…" : "Submit"}
                  </button>
                </div>
              </form>
            </FramedCard>
          )}
        </>
      )}
    </div>
  );
}

export { Contribute };
