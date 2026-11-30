// Runs in the browser before the app starts (Next's instrumentation-client
// convention): starts Sentry, then PostHog analytics.
import * as Sentry from "@sentry/nextjs"
import posthog from "posthog-js"

import { baseSentryOptions } from "@/lib/sentry"

// Errors, tracing and logs (lib/sentry.ts), plus Session Replay. Replay keeps
// its privacy defaults: every piece of text is masked and every image, video
// and embed blocked, since volunteers' work and sign recordings are on screen.
Sentry.init({
  ...baseSentryOptions(),
  integrations: [Sentry.replayIntegration()],
  // Carry traces on to the Go backend, so a page's API calls join its trace.
  tracePropagationTargets: [
    "localhost",
    /^\//,
    ...(process.env.NEXT_PUBLIC_BACKEND_URL ? [process.env.NEXT_PUBLIC_BACKEND_URL] : []),
  ],
  // Record one session in ten, and every session that hits an error.
  replaysSessionSampleRate: 0.1,
  replaysOnErrorSampleRate: 1.0,
})

// Traces page changes made by the App Router.
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart

const posthogKey = process.env.NEXT_PUBLIC_POSTHOG_KEY
const posthogHost = process.env.NEXT_PUBLIC_POSTHOG_HOST

if (posthogKey && posthogHost) {
  posthog.init(posthogKey, {
    api_host: posthogHost,
    defaults: "2026-08-30",
    capture_exceptions: true,
    debug: process.env.NODE_ENV === "development",
  })
} else if (process.env.NODE_ENV === "development") {
  const missingVariable = posthogKey
    ? "NEXT_PUBLIC_POSTHOG_HOST"
    : "NEXT_PUBLIC_POSTHOG_KEY"

  throw new Error(
    `${missingVariable} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${missingVariable} is configured`,
  )
}
