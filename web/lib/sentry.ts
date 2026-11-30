// Options shared by Sentry in all three runtimes: the browser
// (instrumentation-client.ts), Node.js (sentry.server.config.ts) and edge
// (sentry.edge.config.ts). Pure: no Sentry import here, so it is cheap to test.
//
// Off unless NEXT_PUBLIC_SENTRY_DSN is set. sendDefaultPii stays off (its
// default), so Sentry gets no IP addresses, cookies or request bodies.
//
// NEXT_PUBLIC_* variables are read by their literal names in the defaults
// below so Next can inline them into the browser bundle.

/** The share of requests and navigations traced: all of them in development, one in ten elsewhere. */
export const tracesSampleRate = (nodeEnv: string | undefined = process.env.NODE_ENV) =>
  nodeEnv === "development" ? 1.0 : 0.1;

/**
 * The environment events are filed under. NEXT_PUBLIC_SENTRY_ENVIRONMENT
 * when set (e.g. "staging" for the staging branch's deployment, which Vercel
 * calls a preview); otherwise Vercel's own environment (production, preview
 * or development), so previews aren't filed as production; otherwise NODE_ENV.
 */
export const sentryEnvironment = ({
  explicit = process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT,
  vercel = process.env.NEXT_PUBLIC_VERCEL_ENV,
  nodeEnv = process.env.NODE_ENV,
}: { explicit?: string; vercel?: string; nodeEnv?: string } = {}) =>
  explicit?.trim() || vercel?.trim() || nodeEnv || "development";

/** What every runtime passes to Sentry.init: errors, tracing and logs. */
export const baseSentryOptions = ({
  dsn = process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment = sentryEnvironment(),
  nodeEnv = process.env.NODE_ENV,
}: { dsn?: string; environment?: string; nodeEnv?: string } = {}) => ({
  dsn: dsn || undefined,
  environment,
  tracesSampleRate: tracesSampleRate(nodeEnv),
  enableLogs: true,
  debug: false,
});
