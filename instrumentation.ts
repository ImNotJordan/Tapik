import type { Instrumentation } from "next";

/**
 * Server errors (pages, route handlers, server actions) go to the Analytics
 * error list as area "server". Errors in the telemetry routes themselves are
 * skipped, so a broken database can't loop.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PUBLIC_DATA_SOURCE !== "firebase") return;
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
