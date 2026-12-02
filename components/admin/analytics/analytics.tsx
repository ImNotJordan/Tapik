"use client";

import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useDB } from "@/lib/services/data";
import { isFirebaseMode } from "@/lib/services/mode";
import { formatPeso } from "@/lib/pricing";
import { formatMetric, percentile, rate, RANGES, type AnalyticsReport, type RangeDays } from "@/lib/telemetry";
import { formatRelative } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/controls";
import { Tabs } from "@/components/ui/tabs";
import { PageHeader } from "@/components/admin/studio-shell";
import { paymentStats, peopleStats, type PaymentStats, type PeopleStats } from "./business";
import { ColumnChart, LevelChip, Panel, StatTile, StatusRow, type Level } from "./charts";
import { HealthTab, MockNotice, PaymentsTab, PeopleTab, SpeedTab, dayLabel, ratingLevel } from "./sections";

export type Live = Extract<AnalyticsReport, { mode: "firebase" }>;

/** The server report (speed, errors, checks). Keeps the last answer on screen while a new one loads. */
function useReport(days: RangeDays) {
  const [report, setReport] = useState<AnalyticsReport | null>(null);
  const [loading, setLoading] = useState(isFirebaseMode);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!isFirebaseMode) {
      setReport({ mode: "mock", days });
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/analytics?days=${days}`, { cache: "no-store" });
      const data = (await res.json()) as AnalyticsReport | { error: string };
      if (!res.ok || "error" in data) throw new Error("error" in data ? data.error : "Analytics didn't load.");
      setReport(data);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analytics didn't load.");
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  return { report, loading, error, refresh: load };
}

export type Issue = { level: Exclude<Level, "ok" | "none">; title: string; detail: string };

/** Everything that needs the admin, worst first. Shared by Overview and the System status tile. */
function findIssues(live: Live | null, pay: PaymentStats, people: PeopleStats): Issue[] {
  const out: Issue[] = [];
  const now = Date.now();
  if (pay.awaitingReview.count) {
    const oldestH = pay.awaitingReview.oldest ? (now - Date.parse(pay.awaitingReview.oldest)) / 3_600_000 : 0;
    out.push({
      level: oldestH > 24 ? "bad" : "warn",
      title: `${pay.awaitingReview.count} payment${pay.awaitingReview.count === 1 ? "" : "s"} to verify (${formatPeso(pay.awaitingReview.amount)})`,
      detail: `Oldest sent ${formatRelative(pay.awaitingReview.oldest ?? undefined)}. Clients wait for this before their template unlocks.`,
    });
  }
  if (people.cards.missingSnapshot.length) {
    out.push({ level: "bad", title: `${people.cards.missingSnapshot.length} live card${people.cards.missingSnapshot.length === 1 ? " has" : "s have"} no public copy`, detail: "Visitors see “card not available”. Publish them again." });
  }
  if (live) {
    const m = live.mail;
    if (m.unclaimed || m.stuck) out.push({ level: "bad", title: `${m.unclaimed + m.stuck} email${m.unclaimed + m.stuck === 1 ? "" : "s"} not sent after 10 minutes`, detail: "The sendMail function isn't sending. Check MAIL_ENABLED and the function logs in Firebase." });
    if (m.failed) out.push({ level: "warn", title: `${m.failed} email${m.failed === 1 ? "" : "s"} failed`, detail: m.lastError ? `Last error: ${m.lastError.message}` : "See Health for details." });
    if (!live.probes.firestore.ok) out.push({ level: "bad", title: "Database check failed", detail: live.probes.firestore.detail });
    const server = live.areas.server.errors;
    if (server) out.push({ level: "warn", title: `${server} server error${server === 1 ? "" : "s"}`, detail: "Pages or API calls failed on the server. See Health → Errors." });
    const card = live.areas.card;
    if (card.views >= 20 && card.errors / card.views > 0.02) out.push({ level: "warn", title: "Errors on public cards", detail: `${card.errors} errors in ${card.views} visits.` });
    const lcp = percentile("LCP", card.metrics.LCP);
    if (lcp !== null && card.metrics.LCP.n >= 20 && rate("LCP", lcp) === "poor") out.push({ level: "warn", title: "Cards load slowly", detail: `3 in 4 visitors see the card within ${formatMetric("LCP", lcp)}. Aim for under 2.5 s.` });
    if (live.inquiries.unseen) out.push({ level: "warn", title: `${live.inquiries.unseen} unread message${live.inquiries.unseen === 1 ? "" : "s"}`, detail: "People asking for a card. See Messages." });
  }
  if (people.cards.inReview) out.push({ level: "warn", title: `${people.cards.inReview} card${people.cards.inReview === 1 ? "" : "s"} waiting for your review`, detail: "Clients submitted changes that need approval before they go live." });
  if (people.invites.expiringSoon) out.push({ level: "warn", title: `${people.invites.expiringSoon} invite${people.invites.expiringSoon === 1 ? "" : "s"} expire within 2 days`, detail: "Resend them from Clients if the client hasn't joined." });
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === "bad" ? -1 : 1));
}

export function Analytics() {
  const { db, hydrated } = useDB();
  const [days, setDays] = useState<RangeDays>(7);
  const [tab, setTab] = useState("overview");
  const { report, loading, error, refresh } = useReport(days);
  const live = report?.mode === "firebase" ? report : null;

  const pay = useMemo(() => paymentStats(db.templateRequests, days), [db.templateRequests, days]);
  const people = useMemo(() => peopleStats(db, days, { checkSnapshots: isFirebaseMode }), [db, days]);
  const issues = useMemo(() => (hydrated ? findIssues(live, pay, people) : []), [hydrated, live, pay, people]);

  const stale = loading && report !== null;

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <PageHeader
        title="Analytics"
        description={live ? `Updated ${formatRelative(live.generatedAt)}. Days are in Philippine time.` : "Cards, payments and system health."}
        actions={
          isFirebaseMode ? (
            <Button onClick={() => void refresh()} disabled={loading} icon={<RefreshCw aria-hidden className={loading ? "size-4 animate-spin" : "size-4"} />}>
              Refresh
            </Button>
          ) : undefined
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <Segmented<`${RangeDays}`>
          label="Period"
          value={`${days}`}
          onChange={(v) => setDays(Number(v) as RangeDays)}
          options={RANGES.map((d) => ({ value: `${d}` as `${RangeDays}`, label: `Last ${d} days` }))}
        />
        {error && <p role="alert" className="text-sm text-studio-danger-ink">{error}</p>}
      </div>

      <div className={stale ? "opacity-60 transition-opacity" : "transition-opacity"} aria-busy={loading}>
        <Tabs
          label="Analytics sections"
          value={tab}
          onValueChange={setTab}
          tabs={[
            { value: "overview", label: "Overview", content: <Overview live={live} pay={pay} people={people} issues={issues} days={days} loading={!report} /> },
            { value: "speed", label: "Card speed", content: live ? <SpeedTab live={live} cards={db.cards} /> : <MockNotice loading={!report} /> },
            { value: "health", label: "Health", content: <HealthTab live={live} people={people} loading={!report} /> },
            { value: "payments", label: "Payments", content: <PaymentsTab pay={pay} days={days} /> },
            { value: "people", label: "Clients & cards", content: <PeopleTab people={people} live={live} cards={db.cards} /> },
          ]}
        />
      </div>
    </div>
  );
}

function Overview({ live, pay, people, issues, days, loading }: { live: Live | null; pay: PaymentStats; people: PeopleStats; issues: Issue[]; days: number; loading: boolean }) {
  const lcp = live ? percentile("LCP", live.areas.card.metrics.LCP) : null;
  const bad = issues.filter((i) => i.level === "bad").length;
  const systemLevel: Level = bad ? "bad" : issues.length ? "warn" : "ok";

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Card visits"
          value={live ? live.areas.card.views.toLocaleString("en-PH") : "—"}
          sub={live ? `Last ${days} days` : isFirebaseMode ? (loading ? "Loading" : "Not available") : "Live site only"}
        />
        <StatTile
          label="Card load time"
          value={live ? formatMetric("LCP", lcp) : "—"}
          badge={lcp !== null ? <LevelChip level={ratingLevel(rate("LCP", lcp))} label={rate("LCP", lcp) === "good" ? "Fast" : rate("LCP", lcp) === "ni" ? "Could be faster" : "Slow"} /> : undefined}
          sub={lcp !== null ? "3 in 4 visits" : undefined}
        />
        <StatTile label="Collected" value={formatPeso(pay.collected)} sub={`${pay.sales} template sale${pay.sales === 1 ? "" : "s"}, last ${days} days`} />
        <StatTile
          label="System"
          value={systemLevel === "ok" ? "All good" : `${issues.length} to check`}
          badge={<LevelChip level={systemLevel} />}
          sub={`${people.cards.published} live cards, ${people.clients.active} active clients`}
        />
      </div>

      <Panel title="Needs attention" description="Payments, emails, errors and reviews that are waiting on you.">
        {issues.length ? (
          <ul>
            {issues.map((i) => (
              <StatusRow key={i.title} level={i.level} title={i.title} detail={i.detail} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-studio-ink-2">Nothing needs you right now.</p>
        )}
      </Panel>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel title="Card visits per day" description="Page loads of public cards from NFC taps, QR scans and links.">
          {live ? (
            <ColumnChart label="Card visits per day" points={live.daily.card.map((d) => ({ key: d.day, label: dayLabel(d.day), value: d.views }))} format={(n) => Math.round(n).toLocaleString("en-PH")} empty="No card visits in this period yet." />
          ) : (
            <MockNotice loading={loading} compact />
          )}
        </Panel>
        <Panel title="Collected per day" description="Template payments you approved, by approval day.">
          <ColumnChart label="Collected per day" points={pay.daily.map((d) => ({ key: d.day, label: dayLabel(d.day), value: d.amount }))} format={formatPeso} empty="No payments approved in this period." />
        </Panel>
      </div>
    </div>
  );
}
