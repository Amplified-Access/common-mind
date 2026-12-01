import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const getSnapshot = () => window.matchMedia(QUERY).matches;

// The server can't see the setting, so it renders as if motion is on.
const getServerSnapshot = () => false;

/**
 * Whether the visitor asked for reduced motion. Use this in place of motion's
 * own `useReducedMotion`: that one reads the setting on the first browser
 * render, so a page that renders differently for these visitors fails to
 * hydrate. This one hydrates with the server's answer, then re-renders with
 * the visitor's, and follows the setting if it changes.
 */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
