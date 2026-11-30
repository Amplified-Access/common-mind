import type { NextConfig } from "next";
import { withSentryConfig, type SentryBuildOptions } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  // Logos and other images edited in the Studio come from Sanity's CDN.
  images: {
    remotePatterns: [{ protocol: "https", hostname: "cdn.sanity.io" }],
  },
  redirects() {
    return [
      // The playground lives inside Models.
      { source: "/playground", destination: "/models#try", permanent: true },
      { source: "/home", destination: "/", permanent: true },
    ];
  },
};

/**
 * Sentry's build options: source maps go to the org and project named by
 * SENTRY_ORG and SENTRY_PROJECT, using SENTRY_AUTH_TOKEN (which
 * withSentryConfig reads itself). Without them nothing is uploaded.
 */
export function sentryBuildOptions(
  env: Record<string, string | undefined> = process.env,
): SentryBuildOptions {
  return {
    silent: true,
    org: env.SENTRY_ORG || undefined,
    project: env.SENTRY_PROJECT || undefined,
    widenClientFileUpload: true,
    sourcemaps: {
      deleteSourcemapsAfterUpload: true,
    },
  };
}

export default withSentryConfig(nextConfig, sentryBuildOptions());
