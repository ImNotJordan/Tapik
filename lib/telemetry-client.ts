/**
 * Sends telemetry beacons from the browser. Tiny on purpose: public cards load it.
 * Never throws, never blocks the page, never sets cookies.
 */
import { isEmulatorMode, isFirebaseMode } from "@/lib/services/mode";
import { areaOf, cleanMessage, cleanPath, type Beacon, type ErrorBeacon } from "./telemetry";

const ENDPOINT = "/api/telemetry";

/**
 * Only real traffic: the production build on Firebase, or the emulators while developing.
 * A local dev server pointed at production Firebase stays out of the numbers.
 */
export const telemetryEnabled = isFirebaseMode && (process.env.NODE_ENV === "production" || isEmulatorMode);

export function send(beacon: Beacon): void {
  if (!telemetryEnabled || typeof window === "undefined") return;
  try {
    // text/plain keeps sendBeacon a simple request; the route parses the JSON itself.
    const body = JSON.stringify(beacon);
    if (navigator.sendBeacon?.(ENDPOINT, body)) return;
    void fetch(ENDPOINT, { method: "POST", body, keepalive: true, headers: { "content-type": "text/plain" } }).catch(() => {});
  } catch {
    // Telemetry must never break a page.
  }
}

/** Public card slug from a path, if it is one. */
export function slugOf(path: string): string | undefined {
  const m = /^\/c\/([a-z0-9-]{1,80})\/?$/.exec(path);
  return m?.[1];
}

/** At most this many error beacons per page load, and each message once. */
const MAX_ERRORS = 5;
const sentErrors = new Set<string>();

export function reportError(message: string, type: ErrorBeacon["type"], source?: string): void {
  if (typeof window === "undefined") return;
  const path = window.location.pathname;
  if (!areaOf(path)) return;
  const clean = cleanMessage(message || "Unknown error");
  if (sentErrors.has(clean) || sentErrors.size >= MAX_ERRORS) return;
  sentErrors.add(clean);
  send({ kind: "error", path: cleanPath(path), slug: slugOf(path), message: clean, source: source?.split(/[?#]/)[0].split("/").pop()?.slice(0, 80), type });
}
