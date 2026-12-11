import type { Instrumentation } from "next";
import { telemetryEnabled } from "./lib/telemetry-client";

/**
 * Server errors (pages, route handlers, server actions) go to the Analytics
 * error list as area "server". Errors in the telemetry routes themselves are
 * skipped, so a broken database can't loop.
 * Same rule as the browser beacons (telemetryEnabled): the production build, or
 * the emulators while developing. A local dev server pointed at production
 * Firebase (npm run dev) stays out of the error list.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (!telemetryEnabled) return;
  if (request.path.startsWith("/api/telemetry") || request.path.startsWith("/api/analytics")) return;
  try {
    const message = err instanceof Error ? err.message : String(err);
    const digest = typeof err === "object" && err !== null && "digest" in err ? String((err as { digest: unknown }).digest) : "";
    const { recordError } = await import("./lib/telemetry-server");
    await recordError({
      area: "server",
      message: message || `Error ${digest}`,
      source: context.routePath,
      path: request.path,
      type: context.routeType,
    });
  } catch (e) {
    console.error("[telemetry] server error not recorded", e instanceof Error ? e.message : e);
  }
};
