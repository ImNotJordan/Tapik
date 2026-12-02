"use client";

/**
 * Measures how fast each page loads for real visitors (Web Vitals) and reports
 * uncaught browser errors. Mounted once in the root layout; renders nothing.
 *
 * One beacon per page load, sent when the page is hidden (the visitor switches
 * apps or closes the tab), which is when LCP, INP and CLS are final. Studio
 * navigations after the first load are not measured: the first load is what
 * a visitor waits for.
 */
import { useEffect } from "react";
import { useReportWebVitals } from "next/web-vitals";
import { areaOf, cleanPath, MAX_VALUE, METRICS, type Device, type MetricName, type Net } from "@/lib/telemetry";
import { reportError, send, slugOf, telemetryEnabled } from "@/lib/telemetry-client";

type Collected = { path: string; metrics: Partial<Record<MetricName, number>>; sent: boolean };
let page: Collected | null = null;

function device(): Device {
  const w = Math.min(window.screen?.width || window.innerWidth, window.innerWidth || Infinity);
  const touch = window.matchMedia?.("(pointer: coarse)").matches;
  if (touch && w < 600) return "mobile";
  if (touch && w < 1100) return "tablet";
  return w < 600 ? "mobile" : "desktop";
}

function net(): Net {
  const t = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection?.effectiveType;
  return t === "4g" || t === "3g" || t === "2g" || t === "slow-2g" ? t : "unknown";
}

function flush() {
  if (!page || page.sent) return;
  if (!Object.keys(page.metrics).length) return;
  page.sent = true;
  send({ kind: "vitals", path: cleanPath(page.path), slug: slugOf(page.path), metrics: page.metrics, device: device(), net: net() });
}

function currentPage(): Collected | null {
  if (typeof window === "undefined" || !areaOf(window.location.pathname)) return null;
  page ??= { path: window.location.pathname, metrics: {}, sent: false };
  return page;
}

const record: Parameters<typeof useReportWebVitals>[0] = (metric) => {
  const page = currentPage();
  if (!page || page.sent) return;
  const name = metric.name as MetricName;
  if (!METRICS.includes(name)) return;
  // Only the first, full page load: soft navigations and back/forward restores measure something else.
  if (metric.navigationType && metric.navigationType !== "navigate" && metric.navigationType !== "reload") return;
  if (!Number.isFinite(metric.value) || metric.value < 0 || metric.value > MAX_VALUE[name]) return;
  page.metrics[name] = metric.value;
};

export function TelemetryReporter() {
  useReportWebVitals(telemetryEnabled ? record : noop);

  useEffect(() => {
    if (!telemetryEnabled || !currentPage()) return;

    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    const onError = (e: ErrorEvent) => {
      // Cross-origin scripts (extensions, embedded maps) only say "Script error." and are not ours to fix.
      if (!e.filename || !e.filename.startsWith(window.location.origin)) return;
      if (/ResizeObserver loop/.test(e.message)) return;
      reportError(e.message, "runtime", e.filename);
    };
    const onRejection = (e: PromiseRejectionEvent) => {
      const r = e.reason as { message?: unknown; name?: unknown } | undefined;
      // Aborted fetches (leaving a page mid-load) are normal.
      if (r && r.name === "AbortError") return;
      reportError(typeof r?.message === "string" ? r.message : String(e.reason), "promise");
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}

function noop() {}
