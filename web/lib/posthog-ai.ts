import "server-only";

import { PostHog } from "posthog-node";

const posthogKey = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const posthogHost = process.env.NEXT_PUBLIC_POSTHOG_HOST;

const missingVariables = [
  !posthogKey && "NEXT_PUBLIC_POSTHOG_KEY",
  !posthogHost && "NEXT_PUBLIC_POSTHOG_HOST",
].filter((variable): variable is string => Boolean(variable));

if (missingVariables.length > 0 && process.env.NODE_ENV !== "production") {
  for (const variable of missingVariables) {
    console.warn(
      `${variable} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${variable} is configured`,
    );
  }
}

const posthog =
  posthogKey && posthogHost
    ? new PostHog(posthogKey, {
        host: posthogHost,
        flushAt: 1,
        flushInterval: 0,
        requestTimeout: 2_000,
        fetchRetryCount: 0,
        privacyMode: false,
      })
    : null;

type TranslationGeneration = {
  traceId: string;
  model: string;
  input: string;
  direction: string;
  latencyMs: number;
  httpStatus?: number;
  output?: string;
  isError?: boolean;
};

export async function captureTranslationGeneration({
  traceId,
  model,
  input,
  direction,
  latencyMs,
  httpStatus,
  output,
  isError = false,
}: TranslationGeneration) {
  if (!posthog) return;

  try {
    posthog.capture({
      event: "$ai_generation",
      properties: {
        $ai_trace_id: traceId,
        $ai_session_id: null,
        $ai_span_name: "translate_text",
        $ai_model: model,
        $ai_provider: "runpod",
        $ai_input: [{ role: "user", content: input }],
        ...(output && {
          $ai_output_choices: [{ role: "assistant", content: output }],
        }),
        $ai_latency: latencyMs / 1_000,
        ...(httpStatus && { $ai_http_status: httpStatus }),
        ...(isError && { $ai_is_error: true }),
        $ai_translation_direction: direction,
      },
    });
    await posthog.flush().catch(() => {});
  } catch {
    // Observability must not affect the translation response.
  }
}
