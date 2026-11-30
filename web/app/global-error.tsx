"use client"

import * as Sentry from "@sentry/nextjs"
import NextError from "next/error"
import posthog from "posthog-js"
import { useEffect } from "react"

// The last-resort error page for errors the App Router's layouts don't catch.
// Reports the error to Sentry, and to PostHog when it is configured.
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    Sentry.captureException(error)
    if (process.env.NEXT_PUBLIC_POSTHOG_KEY && process.env.NEXT_PUBLIC_POSTHOG_HOST) {
      posthog.captureException(error)
    }
  }, [error])

  return (
    <html lang="en">
      <body>
        <NextError statusCode={0} />
        <button onClick={reset} type="button">
          Try again
        </button>
      </body>
    </html>
  )
}
