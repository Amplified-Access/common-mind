import { describe, expect, it } from "vitest";
import { baseSentryOptions, sentryEnvironment, tracesSampleRate } from "./sentry";

describe("tracesSampleRate", () => {
  it("traces every request in development", () => {
    expect(tracesSampleRate("development")).toBe(1.0);
  });

  it("traces one request in ten everywhere else", () => {
    expect(tracesSampleRate("production")).toBe(0.1);
    expect(tracesSampleRate("test")).toBe(0.1);
    expect(tracesSampleRate(undefined)).toBe(0.1);
  });
});

describe("sentryEnvironment", () => {
  it("uses NEXT_PUBLIC_SENTRY_ENVIRONMENT when it is set", () => {
    expect(sentryEnvironment({ explicit: "staging", vercel: "preview", nodeEnv: "production" })).toBe("staging");
  });

  it("trims the configured name and ignores a blank one", () => {
    expect(sentryEnvironment({ explicit: "  staging ", nodeEnv: "production" })).toBe("staging");
    expect(sentryEnvironment({ explicit: "   ", vercel: "preview", nodeEnv: "production" })).toBe("preview");
  });

  it("falls back to Vercel's environment, so previews aren't reported as production", () => {
    expect(sentryEnvironment({ vercel: "preview", nodeEnv: "production" })).toBe("preview");
    expect(sentryEnvironment({ explicit: "", vercel: "production", nodeEnv: "production" })).toBe("production");
  });

  it("falls back to NODE_ENV off Vercel", () => {
    expect(sentryEnvironment({ nodeEnv: "development" })).toBe("development");
    expect(sentryEnvironment({ vercel: "", nodeEnv: "production" })).toBe("production");
  });

  it("is development when nothing says otherwise", () => {
    expect(sentryEnvironment({ nodeEnv: "" })).toBe("development");
  });
});

describe("baseSentryOptions", () => {
  it("turns on errors, tracing and logs for the given DSN and environment", () => {
    expect(baseSentryOptions({ dsn: "https://k@o1.ingest.sentry.io/2", environment: "staging", nodeEnv: "production" })).toMatchObject({
      dsn: "https://k@o1.ingest.sentry.io/2",
      environment: "staging",
      tracesSampleRate: 0.1,
      enableLogs: true,
      debug: false,
    });
  });

  it("tags every event as the Data Lab's", () => {
    expect(baseSentryOptions({ environment: "production", nodeEnv: "production" }).initialScope).toEqual({ tags: { app: "datalab" } });
  });

  it("samples every trace in development", () => {
    expect(baseSentryOptions({ environment: "development", nodeEnv: "development" }).tracesSampleRate).toBe(1.0);
  });

  it("leaves the DSN undefined when none is configured, which keeps Sentry off", () => {
    expect(baseSentryOptions({ dsn: "", environment: "development", nodeEnv: "development" }).dsn).toBeUndefined();
  });

  // Sentry 11 ignores sendDefaultPii and collects these unless dataCollection says not to.
  it("collects no user info, cookies or HTTP bodies", () => {
    const { dataCollection } = baseSentryOptions({ environment: "production", nodeEnv: "production" });
    expect(dataCollection.userInfo).toBe(false);
    expect(dataCollection.cookies).toBe(false);
    expect(dataCollection.httpBodies).toEqual([]);
  });

  it("leaves out request headers that carry the visitor's IP address or cookies", () => {
    const { dataCollection } = baseSentryOptions({ environment: "production", nodeEnv: "production" });
    expect(dataCollection.httpHeaders.request.deny).toEqual(
      expect.arrayContaining(["x-forwarded-for", "x-real-ip", "forwarded", "x-vercel-forwarded-for", "cookie"]),
    );
  });
});
