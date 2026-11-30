import { randomUUID } from "node:crypto";

import { SeverityNumber } from "@opentelemetry/api-logs";
import { after, NextResponse } from "next/server";

import {
  posthogLogProvider,
  posthogTranslationLogger,
} from "@/instrumentation";
import { captureTranslationGeneration } from "@/lib/posthog-ai";

export const runtime = "nodejs";
export const maxDuration = 120;

const SUPPORTED_MODELS = new Set([
  "luganda-gemma-1b-it",
  "swahili-gemma-1b-it",
  "swahili-nllb-1-3b",
  "swahili-nllb-600m",
]);

const MAX_CHARS = 500;

// The models are served from a Runpod GPU pod running inference/server.py
// behind Runpod's HTTP proxy. TRANSLATE_API_URL points at that pod and
// TRANSLATE_API_KEY is the shared secret the server checks, so the pod
// isn't openly callable by anyone who finds the proxy URL.
const REQUEST_TIMEOUT_MS = 100_000;

type TranslationLogOutcome =
  | "success"
  | "upstream_error"
  | "invalid_upstream_response"
  | "request_error";

function logTranslationOutcome({
  modelSlug,
  direction,
  durationMs,
  outcome,
  upstreamStatus,
}: {
  modelSlug: string;
  direction: string;
  durationMs: number;
  outcome: TranslationLogOutcome;
  upstreamStatus?: number;
}) {
  posthogTranslationLogger?.emit({
    body: "translation request completed",
    severityNumber:
      outcome === "success" ? SeverityNumber.INFO : SeverityNumber.ERROR,
    attributes: {
      event: "translation.request",
      model_slug: modelSlug,
      direction,
      duration_ms: durationMs,
      outcome,
      ...(upstreamStatus && { upstream_status: upstreamStatus }),
    },
  });

  const logProvider = posthogLogProvider;
  if (logProvider) {
    after(() => logProvider.forceFlush().catch(() => {}));
  }
}

export async function POST(request: Request) {
  const apiUrl = process.env.TRANSLATE_API_URL;
  const apiKey = process.env.TRANSLATE_API_KEY;

  if (!apiUrl || !apiKey) {
    return NextResponse.json(
      { error: "Translation service is not configured." },
      { status: 503 },
    );
  }

  const body = await request.json().catch(() => null);
  const modelSlug = typeof body?.modelSlug === "string" ? body.modelSlug : "";
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  const direction = typeof body?.direction === "string" ? body.direction : "";

  if (!SUPPORTED_MODELS.has(modelSlug)) {
    return NextResponse.json({ error: "Unknown model." }, { status: 400 });
  }
  if (!text) {
    return NextResponse.json({ error: "Text is required." }, { status: 400 });
  }
  if (text.length > MAX_CHARS) {
    return NextResponse.json(
      { error: `Text must be ${MAX_CHARS} characters or fewer.` },
      { status: 400 },
    );
  }

  const traceId = randomUUID();
  const startedAt = Date.now();

  try {
    const res = await fetch(`${apiUrl.replace(/\/$/, "")}/translate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": apiKey,
      },
      body: JSON.stringify({
        model_slug: modelSlug,
        text,
        direction,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!res.ok) {
      const latencyMs = Date.now() - startedAt;
      after(() => captureTranslationGeneration({
        traceId,
        model: modelSlug,
        input: text,
        direction,
        latencyMs,
        httpStatus: res.status,
        isError: true,
      }));
      logTranslationOutcome({
        modelSlug,
        direction,
        durationMs: latencyMs,
        outcome: "upstream_error",
        upstreamStatus: res.status,
      });

      if (res.status === 503) {
        return NextResponse.json(
          { error: "The models are still starting up. Please try again shortly." },
          { status: 503 },
        );
      }
      return NextResponse.json(
        { error: "Translation service is unavailable right now." },
        { status: 502 },
      );
    }

    const data = (await res.json()) as { translation?: string };
    if (!data.translation) {
      const latencyMs = Date.now() - startedAt;
      after(() => captureTranslationGeneration({
        traceId,
        model: modelSlug,
        input: text,
        direction,
        latencyMs,
        httpStatus: res.status,
        isError: true,
      }));
      logTranslationOutcome({
        modelSlug,
        direction,
        durationMs: latencyMs,
        outcome: "invalid_upstream_response",
        upstreamStatus: res.status,
      });
      return NextResponse.json({ error: "Translation failed." }, { status: 502 });
    }

    const latencyMs = Date.now() - startedAt;
    after(() => captureTranslationGeneration({
      traceId,
      model: modelSlug,
      input: text,
      output: data.translation,
      direction,
      latencyMs,
      httpStatus: res.status,
    }));
    logTranslationOutcome({
      modelSlug,
      direction,
      durationMs: latencyMs,
      outcome: "success",
      upstreamStatus: res.status,
    });

    return NextResponse.json({ translation: data.translation });
  } catch {
    const latencyMs = Date.now() - startedAt;
    after(() => captureTranslationGeneration({
      traceId,
      model: modelSlug,
      input: text,
      direction,
      latencyMs,
      isError: true,
    }));
    logTranslationOutcome({
      modelSlug,
      direction,
      durationMs: latencyMs,
      outcome: "request_error",
    });
    return NextResponse.json(
      { error: "Translation service is unavailable right now." },
      { status: 502 },
    );
  }
}
