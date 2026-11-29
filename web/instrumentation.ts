import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { BatchLogRecordProcessor, LoggerProvider } from "@opentelemetry/sdk-logs";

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

export const posthogLogProvider =
  posthogKey && posthogHost
    ? new LoggerProvider({
        resource: resourceFromAttributes({ "service.name": "common-mind-web" }),
        processors: [
          new BatchLogRecordProcessor({
            exporter: new OTLPLogExporter({
              url: new URL("/i/v1/logs", posthogHost).toString(),
              headers: {
                Authorization: `Bearer ${posthogKey}`,
                "Content-Type": "application/json",
              },
              timeoutMillis: 2_000,
            }),
          }),
        ],
      })
    : null;

export const posthogTranslationLogger = posthogLogProvider?.getLogger(
  "posthog-translation",
);

export function register() {}
