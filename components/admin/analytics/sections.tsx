"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { getTemplate } from "@/templates/registry";
import { formatPeso } from "@/lib/pricing";
import { isFirebaseMode } from "@/lib/services/mode";
import {
  AREA_LABEL,
  METRIC_INFO,
  METRICS,
  NETS,
  formatMetric,
  percentile,
  rate,
  type Area,
  type MetricName,
  type Rating,
} from "@/lib/telemetry";
import type { Card } from "@/lib/types";
import { formatDate, formatRelative } from "@/lib/utils";
import { StatusChip } from "@/components/ui/status-chip";
import type { Live } from "./analytics";
import type { PaymentStats, PeopleStats } from "./business";
import { ColumnChart, LevelChip, MeterList, Panel, RatingBar, StatTile, StatusRow, TableView, pct, type Level } from "./charts";

const DAY_FMT = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", timeZone: "UTC" });
/** "Dec 2" for a day key (the key is already in Philippine time). */
export function dayLabel(day: string): string {
  return DAY_FMT.format(new Date(`${day}T00:00:00Z`));
}

export function ratingLevel(r: Rating): Level {
  return r === "good" ? "ok" : r === "ni" ? "warn" : "bad";
}

const RATING_WORD: Record<Rating, string> = { good: "Good", ni: "Needs work", poor: "Poor" };

const count = (n: number) => n.toLocaleString("en-PH");

export function MockNotice({ loading, compact }: { loading: boolean; compact?: boolean }) {
  if (loading) return <p className="text-sm text-studio-ink-3">Loading.</p>;
  const text = isFirebaseMode
    ? "This part didn't load. Use Refresh to try again."
    : "Visits, speed and errors are measured on the live site. This demo build keeps its data in your browser, so there's nothing to measure here.";
  return compact ? <p className="text-sm text-studio-ink-3">{text}</p> : <Panel title="Measured on the live site"><p className="text-sm text-studio-ink-2">{text}</p></Panel>;
}

function cardName(cards: Card[], cardId: string, slug: string): string {
  return cards.find((c) => c.id === cardId)?.name || slug || cardId;
}

/* ------------------------------------------------------------ card speed */

export function SpeedTab({ live, cards }: { live: Live; cards: Card[] }) {
  const a = live.areas.card;
  const visits = a.views;
  const deviceRows = (["mobile", "tablet", "desktop"] as const).map((d) => ({ key: d, label: d[0].toUpperCase() + d.slice(1), value: a.devices[d] ?? 0, display: pct(a.devices[d] ?? 0, visits) }));
  const netLabel: Record<string, string> = { "4g": "4G or Wi-Fi", "3g": "3G", "2g": "2G", "slow-2g": "Very slow", unknown: "Not reported (iPhone, some browsers)" };
  const netRows = NETS.map((n) => ({ key: n, label: netLabel[n], value: a.nets[n] ?? 0, display: pct(a.nets[n] ?? 0, visits) })).filter((r) => r.value > 0);
  const perCard = live.cards.slice(0, 20);

  return (
    <div className="flex flex-col gap-5">
      <p className="max-w-3xl text-sm text-studio-ink-2">
        Measured on real visitors’ phones when they open a card. Each number is what <strong className="font-semibold text-studio-ink">3 in 4 visits</strong> were as fast as, or faster (the 75th percentile, the same way Google scores sites). {count(visits)} visits in this period.
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {METRICS.map((m) => (
          <MetricTile key={m} metric={m} live={live} area="card" />
        ))}
      </div>

      <Panel title="Card load time per day" description="Time until the card is visible, for 3 in 4 visits that day.">
        <ColumnChart
          label="Card load time per day"
          points={live.daily.card.map((d) => ({ key: d.day, label: dayLabel(d.day), value: percentile("LCP", d.lcp) ?? 0 }))}
          format={(n) => formatMetric("LCP", n)}
          empty="No visits measured in this period yet."
        />
      </Panel>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel title="Devices" description="Share of card visits.">
          <MeterList caption="Visits by device" rows={deviceRows} max={visits} empty="No visits yet." />
        </Panel>
        <Panel title="Networks" description="What the visitor's browser reported. Slow networks explain slow loads that the card can't fix.">
          <MeterList caption="Visits by network" rows={netRows} max={visits} empty="No visits yet." />
        </Panel>
      </div>

      <Panel title="By card" description="Most visited first. Load time and tap response are for 3 in 4 visits.">
        {perCard.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-xs text-studio-ink-3">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">Card</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Visits</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Load time</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Tap response</th>
                  <th scope="col" className="py-2 text-right font-medium">Errors</th>
                </tr>
              </thead>
              <tbody>
                {perCard.map((c) => {
                  const lcp = percentile("LCP", c.lcp);
                  const inp = percentile("INP", c.inp);
                  return (
                    <tr key={c.cardId} className="border-t border-studio-line">
                      <td className="py-2 pr-3">
                        <Link href={`/admin/cards/${c.cardId}`} className="font-medium text-studio-ink underline-offset-2 hover:underline">{cardName(cards, c.cardId, c.slug)}</Link>
                        {c.slug && <span className="block text-xs text-studio-ink-3">/c/{c.slug}</span>}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">{count(c.views)}</td>
                      <td className="py-2 pr-3"><MetricCell metric="LCP" value={lcp} /></td>
                      <td className="py-2 pr-3"><MetricCell metric="INP" value={inp} /></td>
                      <td className="py-2 text-right tabular-nums">{c.errors ? count(c.errors) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-studio-ink-3">No card visits in this period yet.</p>
        )}
      </Panel>
    </div>
  );
}

function MetricCell({ metric, value }: { metric: MetricName; value: number | null }) {
  if (value === null) return <span className="text-studio-ink-3">No data</span>;
  const r = rate(metric, value);
  return (
    <span className="inline-flex items-center gap-2">
      <span className="tabular-nums">{formatMetric(metric, value)}</span>
      <LevelChip level={ratingLevel(r)} label={RATING_WORD[r]} />
    </span>
  );
}

function MetricTile({ metric, live, area }: { metric: MetricName; live: Live; area: Area }) {
  const agg = live.areas[area].metrics[metric];
  const p75 = percentile(metric, agg);
  const r = p75 === null ? null : rate(metric, p75);
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-2xl border border-studio-line bg-studio-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm text-studio-ink-3">{METRIC_INFO[metric].label}</p>
        {r && <LevelChip level={ratingLevel(r)} label={RATING_WORD[r]} />}
      </div>
      <p className="text-2xl font-semibold tracking-[-0.02em]">{formatMetric(metric, p75)}</p>
      <p className="text-xs text-studio-ink-3">{METRIC_INFO[metric].plain}</p>
      <RatingBar split={{ good: agg.good, ni: agg.ni, poor: agg.poor }} />
    </div>
  );
}

/* ---------------------------------------------------------------- health */

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

function probeLevel(ok: boolean, ms: number | null, slowMs: number): Level {
  if (!ok) return "bad";
  return ms !== null && ms > slowMs ? "warn" : "ok";
}

export function HealthTab({ live, people, loading }: { live: Live | null; people: PeopleStats; loading: boolean }) {
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const missing = people.cards.missingSnapshot.length;

  return (
    <div className="flex flex-col gap-5">
      <Panel title="Live checks" description="Run when this page loads. Times are from the server to each Google service.">
        <ul>
          {live ? (
            <>
              <StatusRow level={probeLevel(live.probes.firestore.ok, live.probes.firestore.ms, 800)} title="Database (Firestore)" detail={live.probes.firestore.ok ? "Cards, clients and payments are readable." : live.probes.firestore.detail} value={live.probes.firestore.ms !== null ? `${live.probes.firestore.ms} ms` : undefined} />
              <StatusRow level={probeLevel(live.probes.auth.ok, live.probes.auth.ms, 1500)} title="Sign-in (Firebase Auth)" detail="Your session was verified, so admin and client sign-in work." value={`${live.probes.auth.ms} ms`} />
              <StatusRow level={live.probes.mail.ok ? "ok" : live.mail.unclaimed || live.mail.stuck ? "bad" : "warn"} title="Email delivery" detail={live.probes.mail.detail} value={live.mail.lastSentAt ? `Last sent ${formatRelative(live.mail.lastSentAt)}` : undefined} />
              <StatusRow
                level={live.mail.unclaimed ? "bad" : live.mail.total ? "ok" : "none"}
                title="Background functions"
                detail={live.mail.unclaimed ? "Emails are queued but no function picked them up. The functions may be off or failing to deploy." : live.mail.total ? "The functions picked up every email in this period." : "No emails in this period to judge by."}
              />
            </>
          ) : (
            <li className="py-3"><MockNotice loading={loading} compact /></li>
          )}
          {isFirebaseMode && (
            <StatusRow level={missing ? "bad" : "ok"} title="Public card copies" detail={missing ? `${missing} published card${missing === 1 ? " is" : "s are"} missing the copy visitors see. Publish again from the card's editor.` : "Every published card has its public copy."} />
          )}
          <StatusRow level={online ? "ok" : "bad"} title="This browser’s connection" detail={online ? "Online. Your edits save as you go." : "Offline. Edits are kept and save when the connection is back."} />
        </ul>
      </Panel>

      {live && (
        <>
          <Panel title="Speed for clients and for you" description="First page load in the client portal and in Tapik Studio, for 3 in 4 visits.">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {(["portal", "studio"] as const).map((area) => {
                const a = live.areas[area];
                const lcp = percentile("LCP", a.metrics.LCP);
                const inp = percentile("INP", a.metrics.INP);
                return (
                  <div key={area} className="flex flex-col gap-2 rounded-xl bg-studio-sunken/50 p-4">
                    <p className="font-semibold">{AREA_LABEL[area]}</p>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                      <div><dt className="text-xs text-studio-ink-3">Page loads</dt><dd className="tabular-nums">{count(a.views)}</dd></div>
                      <div><dt className="text-xs text-studio-ink-3">Errors</dt><dd className="tabular-nums">{count(a.errors)}</dd></div>
                      <div><dt className="text-xs text-studio-ink-3">Load time</dt><dd><MetricCell metric="LCP" value={lcp} /></dd></div>
                      <div><dt className="text-xs text-studio-ink-3">Tap response</dt><dd><MetricCell metric="INP" value={inp} /></dd></div>
                    </dl>
                  </div>
                );
              })}
            </div>
          </Panel>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Panel title="Errors per day" description="Browser and server errors, all areas.">
              <ColumnChart
                label="Errors per day"
                points={live.daily.card.map((d, i) => ({ key: d.day, label: dayLabel(d.day), value: (["card", "portal", "studio", "site", "server"] as const).reduce((s, a) => s + (live.daily[a][i]?.errors ?? 0), 0) }))}
                format={(n) => Math.round(n).toLocaleString("en-PH")}
                empty="No errors in this period."
              />
            </Panel>
            <Panel title="Errors by area" description="Where they happened.">
              <MeterList
                caption="Errors by area"
                rows={(Object.keys(AREA_LABEL) as Area[]).map((a) => ({ key: a, label: AREA_LABEL[a], value: live.areas[a].errors, display: count(live.areas[a].errors) })).sort((x, y) => y.value - x.value)}
                empty="No errors in this period."
              />
            </Panel>
          </div>

          <Panel title="Error list" description="The same error is grouped. Messages have emails, tokens and query strings removed.">
            {live.errorGroups.length ? (
              <ul className="flex flex-col">
                {live.errorGroups.map((g) => (
                  <li key={g.id} className="flex flex-col gap-1 border-b border-studio-line py-3 last:border-b-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <LevelChip level={g.area === "server" ? "bad" : "warn"} label={AREA_LABEL[g.area]} />
                      <span className="text-xs text-studio-ink-3">{g.count}× · last {formatRelative(g.lastSeen)} · {g.type}</span>
                    </div>
                    <p className="font-mono text-xs break-words text-studio-ink">{g.message}</p>
                    <p className="text-xs break-all text-studio-ink-3">{[g.path, g.source].filter(Boolean).join(" · ")}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-studio-ink-2">No errors in this period.</p>
            )}
          </Panel>

          <Panel title="Email" description="Invites, sign-in links, payment emails and message alerts.">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatTile label="Queued" value={count(live.mail.total)} />
              <StatTile label="Sent" value={count(live.mail.sent)} sub={live.mail.total ? pct(live.mail.sent, live.mail.total) : undefined} />
              <StatTile label="Failed" value={count(live.mail.failed)} />
              <StatTile label="Waiting" value={count(live.mail.unclaimed + live.mail.stuck)} sub="Over 10 minutes" />
            </div>
            {live.mail.lastError && (
              <p className="text-sm text-studio-ink-2">
                Last failure {live.mail.lastError.at ? formatRelative(live.mail.lastError.at) : ""}: <span className="font-mono text-xs">{live.mail.lastError.message}</span>
              </p>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}

/* -------------------------------------------------------------- payments */

export function PaymentsTab({ pay, days }: { pay: PaymentStats; days: number }) {
  const f = pay.funnel;
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Collected" value={formatPeso(pay.collected)} sub={`${pay.sales} sale${pay.sales === 1 ? "" : "s"}, last ${days} days`} />
        <StatTile
          label="To verify"
          value={formatPeso(pay.awaitingReview.amount)}
          badge={pay.awaitingReview.count ? <LevelChip level="warn" label={`${pay.awaitingReview.count} waiting`} /> : <LevelChip level="ok" label="None" />}
          sub={pay.awaitingReview.oldest ? `Oldest ${formatRelative(pay.awaitingReview.oldest)}` : undefined}
        />
        <StatTile label="Waiting for the client to pay" value={formatPeso(pay.awaitingPayment.amount)} sub={`${pay.awaitingPayment.count} request${pay.awaitingPayment.count === 1 ? "" : "s"}`} />
        <StatTile label="Time to verify" value={pay.medianReviewHours === null ? "—" : pay.medianReviewHours < 1 ? `${Math.max(1, Math.round(pay.medianReviewHours * 60))} min` : `${pay.medianReviewHours.toFixed(1)} h`} sub="Median, from proof sent to unlock" />
      </div>

      <Panel title="Collected per day" description="By the day you approved the payment.">
        <ColumnChart label="Collected per day" points={pay.daily.map((d) => ({ key: d.day, label: dayLabel(d.day), value: d.amount }))} format={formatPeso} empty="No payments approved in this period." />
      </Panel>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel title="Template requests" description={`Made in the last ${days} days, and how far they got.`}>
          <MeterList
            caption="Request funnel"
            max={f.requested}
            rows={[
              { key: "req", label: "Requested", value: f.requested, display: count(f.requested) },
              { key: "sub", label: "Paid or proof sent", value: f.submitted, display: `${count(f.submitted)} · ${pct(f.submitted, f.requested)}` },
              { key: "unl", label: "Unlocked", value: f.unlocked, display: `${count(f.unlocked)} · ${pct(f.unlocked, f.requested)}` },
            ]}
            empty="No requests in this period."
          />
          <p className="text-xs text-studio-ink-3">
            {f.declined} declined · {f.cancelled} cancelled by the client · {pay.rejectedProofs} with a payment proof sent back
          </p>
        </Panel>
        <Panel title="By template" description="What clients paid for.">
          <MeterList
            caption="Collected by template"
            rows={pay.byTemplate.map((t) => ({ key: t.templateId, label: getTemplate(t.templateId).name, value: t.amount, display: `${formatPeso(t.amount)} · ${t.count}` }))}
            empty="No sales in this period."
          />
        </Panel>
      </div>

      {(pay.underpaid.length > 0 || pay.free > 0 || pay.byAdmin > 0) && (
        <Panel title="Worth a look" description="Unlocks that didn't bring in the full price.">
          <ul>
            {pay.underpaid.map((r) => (
              <StatusRow key={r.id} level="warn" title={`${getTemplate(r.templateId).name}: paid ${formatPeso(r.payment?.amountPaid ?? r.paidAmount ?? 0)} of ${formatPeso(r.price)}`} detail={`Approved ${formatDate(r.approvedAt ?? r.resolvedAt)}${r.payment?.referenceNo ? ` · Ref ${r.payment.referenceNo}` : ""}`} />
            ))}
            {pay.free > 0 && <StatusRow level="none" title={`${pay.free} unlocked for free`} detail="Approved with a reason and no payment." />}
            {pay.byAdmin > 0 && <StatusRow level="none" title={`${pay.byAdmin} unlocked by an admin`} detail="Unlocked while making the card, outside the client portal." />}
          </ul>
        </Panel>
      )}

      <Panel title="Recent unlocks" action={<Link href="/admin/template-requests" className="text-sm font-medium text-studio-action-ink underline-offset-2 hover:underline">All requests</Link>}>
        {pay.recent.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="text-xs text-studio-ink-3">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">Template</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Status</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Amount</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Reference</th>
                  <th scope="col" className="py-2 font-medium">Approved</th>
                </tr>
              </thead>
              <tbody>
                {pay.recent.map((r) => (
                  <tr key={r.id} className="border-t border-studio-line">
                    <td className="py-2 pr-3 font-medium">{getTemplate(r.templateId).name}</td>
                    <td className="py-2 pr-3"><StatusChip kind="request" status={r.status} size="sm" /></td>
                    <td className="py-2 pr-3 text-right tabular-nums">{r.kind === "free" ? "Free" : formatPeso(r.amount)}</td>
                    <td className="py-2 pr-3 text-studio-ink-2">{r.payment?.referenceNo ?? r.paymentRef ?? "—"}</td>
                    <td className="py-2 text-studio-ink-2">{formatDate(r.approvedAt ?? r.resolvedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-studio-ink-3">No unlocks in this period.</p>
        )}
      </Panel>
    </div>
  );
}

/* ------------------------------------------------------- clients & cards */

export function PeopleTab({ people, live, cards }: { people: PeopleStats; live: Live | null; cards: Card[] }) {
  const { cards: c, clients: cl, invites: inv } = people;
  const top = live?.cards.slice(0, 8) ?? [];
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Cards" value={count(c.total)} sub={`${c.published} live, ${c.drafts} drafts, ${c.newInRange} new`} />
        <StatTile label="Clients" value={count(cl.total)} sub={`${cl.active} active, ${cl.invited} invited, ${cl.disabled} disabled`} />
        <StatTile label="Clients who signed in" value={count(cl.activeInRange)} sub={`${cl.quiet} active client${cl.quiet === 1 ? "" : "s"} quiet for 30+ days`} />
        <StatTile label="Open invites" value={count(inv.open)} badge={inv.expiringSoon ? <LevelChip level="warn" label={`${inv.expiringSoon} expiring`} /> : undefined} sub={`${inv.expired} expired`} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel title="Invites" description="Sent in this period, and how far clients got.">
          <MeterList
            caption="Invite funnel"
            max={inv.sentInRange}
            rows={[
              { key: "sent", label: "Sent", value: inv.sentInRange, display: count(inv.sentInRange) },
              { key: "opened", label: "Opened", value: inv.opened, display: `${count(inv.opened)} · ${pct(inv.opened, inv.sentInRange)}` },
              { key: "accepted", label: "Joined", value: inv.accepted, display: `${count(inv.accepted)} · ${pct(inv.accepted, inv.sentInRange)}` },
            ]}
            empty="No invites sent in this period."
          />
        </Panel>
        <Panel title="Card status">
          <ul>
            <StatusRow level={c.inReview ? "warn" : "ok"} title="Waiting for your review" value={count(c.inReview)} />
            <StatusRow level={c.unpublishedChanges ? "warn" : "ok"} title="Live cards with unpublished edits" detail="Visitors still see the older version." value={count(c.unpublishedChanges)} />
            {isFirebaseMode && <StatusRow level={c.missingSnapshot.length ? "bad" : "ok"} title="Live cards missing their public copy" value={count(c.missingSnapshot.length)} />}
          </ul>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel title="Templates in use" description="All cards, live and draft.">
          <MeterList caption="Cards by template" rows={people.templates.slice(0, 10).map((t) => ({ key: t.templateId, label: getTemplate(t.templateId).name, value: t.count, display: count(t.count) }))} empty="No cards yet." />
          {people.templates.length > 10 && <TableView caption="Cards by template" head={["Template", "Cards"]} rows={people.templates.map((t) => [getTemplate(t.templateId).name, count(t.count)])} />}
        </Panel>
        <Panel title="Most visited cards" description="In this period.">
          {live ? (
            <MeterList caption="Visits by card" rows={top.map((t) => ({ key: t.cardId, label: cardName(cards, t.cardId, t.slug), value: t.views, display: count(t.views) }))} empty="No card visits in this period yet." />
          ) : (
            <MockNotice loading={false} compact />
          )}
        </Panel>
      </div>
    </div>
  );
}
