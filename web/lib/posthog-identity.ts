// When Firebase reports nobody signed in, whether PostHog's identity must be
// cleared. Pure, so it is cheap to test; components/data-lab/auth-provider.tsx
// calls it.

/**
 * True when someone signed out on this page (identifiedThisPage), or when
 * PostHog's storage still holds a signed-in user from an earlier visit
 * (userState, PostHog's persisted `$user_state`, is "identified"). Otherwise
 * false: resetting an anonymous visitor on every load would give them a new
 * ID each time.
 */
export function resetOnSignOut(identifiedThisPage: string | null, userState: unknown): boolean {
  return identifiedThisPage !== null || userState === "identified";
}
