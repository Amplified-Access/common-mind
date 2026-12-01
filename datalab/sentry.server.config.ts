// Sentry in the Node.js runtime, loaded by register() in instrumentation.ts.
// Errors, tracing and logs; the options are shared with the other runtimes (lib/sentry.ts).
import * as Sentry from "@sentry/nextjs";
import { baseSentryOptions } from "@/lib/sentry";

Sentry.init(baseSentryOptions());
