"use client";

/* eslint-disable @next/next/no-img-element -- previews of local uploads (data URLs) */
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, CircleAlert, Gift, Link2, Trash2, Wallet } from "lucide-react";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { type UploadKind, markPublished, publishCard, patchCard, uploadImage } from "@/lib/services/cards";
import { assignClientToCard } from "@/lib/services/clients";
import { createCard } from "@/lib/store/actions";
import { flushDB } from "@/lib/store/db";
import { useDB } from "@/lib/services/data";
import { pricingOf, toggleFavoriteTemplate } from "@/lib/services/templates";
import { sampleBundle } from "@/lib/mock";
import { formatPeso } from "@/lib/pricing";
import { templatePricing } from "@/lib/entitlements";
import type { CardBundle } from "@/lib/types";
import { cn, publicCardUrl, uid } from "@/lib/utils";
import { validateEmail, validatePhone } from "@/lib/validate";
import { Button, LinkButton } from "@/components/ui/button";
import { DevicePreview } from "@/components/ui/device-preview";
import { Dropzone, useUploadQueue } from "@/components/ui/dropzone";
import { Field, Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { CardRenderer } from "@/components/card/card-renderer";
import { AccessBadge } from "@/components/templates/access-badge";
import { TemplateBrowser } from "@/components/templates/template-browser";
import { itemLook, templateItems } from "@/components/templates/template-items";
import { PageHeader } from "./studio-shell";

type Step = "template" | "content" | "share";
const STEPS: { id: Step; label: string }[] = [
  { id: "template", label: "Template" },
  { id: "content", label: "The card" },
  { id: "share", label: "Share" },
];
/**
 * Make the card and publish it. The name on the card becomes a client.
 * Share is the last step: a link they can open.
 */
export function NewCardFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const { db, hydrated } = useDB();
  const lib = db.library;
  const items = useMemo(() => templateItems(lib).filter((i) => !lib.disabledTemplates.includes(i.manifest.id)), [lib]);

  const asked = params.get("step");
  const initialStep = STEPS.find((s) => s.id === asked)?.id ?? (asked === "invite" || asked === "client" ? "share" : "template");
  const [step, setStep] = useState<Step>(initialStep);
  const index = STEPS.findIndex((s) => s.id === step);
  const [reached, setReached] = useState(index);

  // The Default template is preselected unless the link names one (?template=).
  const [pickedKey, setPickedKey] = useState<string | null>(params.get("template"));
  const defaultItem = items.find((i) => i.key === lib.defaultTemplateId) ?? items[0];
  const item = items.find((i) => i.key === pickedKey) ?? defaultItem;
  const pricing = pricingOf(db);
  const itemPrice = templatePricing(item.manifest.id, pricing);
  const paid = itemPrice.tier === "paid";
  /** For a paid template: unlock it now (paid upfront or comped), or start the card on the Default. */
  const [unlock, setUnlock] = useState<UnlockChoice>({ mode: null, how: "paid", reference: "", reason: "" });
  const [unlockTried, setUnlockTried] = useState(false);
  const pick = (key: string) => {
    if (key !== item.key) {
      setUnlock({ mode: null, how: "paid", reference: "", reason: "" });
      setUnlockTried(false);
    }
    setPickedKey(key);
  };
  const startOnDefault = paid && unlock.mode === "default";
  // The template the card is created on.
  const cardItem = startOnDefault ? defaultItem : item;
  const look = itemLook(cardItem);
  const usageMap = useMemo(() => {
    const m = new Map<string, number>();
    db.cards.forEach((c) => m.set(c.templateId, (m.get(c.templateId) ?? 0) + 1));
    return m;
  }, [db.cards]);
  const usage = useCallback((id: string) => usageMap.get(id) ?? 0, [usageMap]);

  const [contentTried, setContentTried] = useState(false);
  const [starter, setStarter] = useState<{ title: string; name?: string; phone?: string; email?: string; company?: string }>({ title: "" });
  const [media, setMedia] = useState<{ logoUrl?: string; agentPhotoUrl?: string; backgroundPhotoUrl?: string }>({});
  const cardName = starter.name ?? "";
  const cardPhone = starter.phone ?? "";
  const cardEmail = starter.email ?? "";
  const cardCompany = starter.company ?? "";
  const cardPhoneCheck = validatePhone(cardPhone);
  const cardEmailCheck = validateEmail(cardEmail);

  const [making, setMaking] = useState(false);
  const [view, setView] = useState<{ slug: string } | null>(null);
  // Reserved now so photos added before the card exists upload into its folder.
  const [newCardId] = useState(() => uid("card"));

  const go = (next: Step) => {
    if (view && next !== "share") return;
    const i = STEPS.findIndex((s) => s.id === next);
    setStep(next);
    setReached((r) => Math.max(r, i));
    requestAnimationFrame(() => document.getElementById("step-heading")?.focus());
  };

  const next = () => {
    if (step === "template") {
      if (paid && !unlock.mode) {
        setUnlockTried(true);
        requestAnimationFrame(() => document.getElementById("nc-unlock-now")?.focus());
        return;
      }
      go("content");
    } else if (step === "content") {
      setContentTried(true);
      if (!cardName.trim()) return document.getElementById("nc-card-name")?.focus();
      if (!cardPhoneCheck.ok) return document.getElementById("nc-card-phone")?.focus();
      if (!cardEmailCheck.ok) return document.getElementById("nc-card-email")?.focus();
      go("share");
    }
  };

  const back = () => index > 0 && go(STEPS[index - 1].id);

  /** Publish the card and add it to Clients. Share ends the new-card process. */
  const createViewable = async () => {
    if (view || making) return;
    if (!cardName.trim() || !cardPhoneCheck.ok || !cardEmailCheck.ok) {
      setContentTried(true);
      go("content");
      return;
    }
    setMaking(true);
    const card = createCard({
      id: newCardId,
      look,
      name: cardName.trim(),
      title: starter.title.trim() || undefined,
      phone: cardPhoneCheck.value || undefined,
      email: cardEmailCheck.value || undefined,
    });
    patchCard(card.id, {
      ...(cardCompany.trim() ? { company: cardCompany.trim() } : {}),
      ...(media.agentPhotoUrl ? { agentPhotoUrl: media.agentPhotoUrl } : {}),
      ...(media.backgroundPhotoUrl ? { backgroundPhotoUrl: media.backgroundPhotoUrl } : {}),
      ...(media.logoUrl ? { logoUrl: media.logoUrl } : {}),
    });
    const saved = await flushDB();
    if (!saved.ok) {
      setMaking(false);
      toast.error("The card wasn’t created", { description: saved.error });
      return;
    }
    const pub = await publishCard(card.id);
    if (!pub.ok) {
      setMaking(false);
      toast.error("The card was saved, but it isn’t public yet", { description: `${pub.error} Open it from Cards and publish it.` });
      router.push(`/admin/cards/${card.id}`);
      return;
    }
    markPublished(card.id, pub.data.publishedAt);
    const assigned = await assignClientToCard({
      cardId: card.id,
      client: {
        name: cardName.trim(),
        email: cardEmailCheck.value || "",
        phone: cardPhoneCheck.value || undefined,
        company: cardCompany.trim() || undefined,
      },
      permissions: { clientCanPublish: false, requireReview: true },
      unlock: paid && unlock.mode === "unlock" ? { paid: unlock.how === "paid", reference: unlock.how === "paid" ? unlock.reference : undefined, reason: unlock.how === "comp" ? unlock.reason : undefined } : undefined,
    });
    setView({ slug: pub.data.slug || card.slug });
    setMaking(false);
    if (!assigned.ok) {
      toast.error("The card is live, but it isn’t in Clients yet", { description: assigned.error });
      return;
    }
    toast.success("This card is in Clients", { description: "Send them the link so they can look at it." });
  };

  /* Preview of the card as it will be created */
  const sample = useMemo(() => sampleBundle(), []);
  const previewPhone = cardPhoneCheck.ok && cardPhoneCheck.value ? cardPhoneCheck.value : "+63 900 000 0000";
  const previewEmail = cardEmailCheck.ok && cardEmailCheck.value ? cardEmailCheck.value : undefined;
  // Plain derivation; the React Compiler memoizes it.
  const previewBundle = ((): CardBundle => {
    const base = { ...sample, photos: [], socials: [], orgMembers: [], orgChart: undefined };
    return {
      ...base,
      card: {
        ...base.card,
        ...look,
        sectionOrder: item.manifest.defaultSectionOrder,
        name: cardName.trim() || "Name on the card",
        title: starter.title.trim() || undefined,
        company: cardCompany.trim() || undefined,
        credential: undefined,
        quote: undefined,
        description: undefined,
        address: undefined,
        agentPhotoUrl: media.agentPhotoUrl,
        backgroundPhotoUrl: media.backgroundPhotoUrl,
        logoUrl: media.logoUrl,
        logoDarkUrl: undefined,
        phone: previewPhone,
        email: previewEmail,
        messageChannel: "sms",
      },
    };
  })();

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-6 px-4 py-6 pb-28 sm:px-6 lg:px-10 lg:pt-10 lg:pb-28">
      <PageHeader title="New card" description="Make the card, publish it, and it shows up in Clients." actions={<LinkButton href="/admin">Cancel</LinkButton>} />

      <Stepper index={index} reached={reached} onGo={go} />

      <h2 id="step-heading" tabIndex={-1} className="text-lg font-semibold tracking-[-0.01em] focus:outline-none">
        {STEPS[index].label}
      </h2>

      {step === "template" && (
        <div className="flex flex-col gap-4">
          <p className="max-w-2xl text-sm text-studio-ink-2">
            <span className="font-semibold text-studio-ink">{defaultItem.name}</span> is the Default and free. Other templates have a one-time price per card: unlock one now, or start on the Default and let the client request it later. Themes and colors are always free.
          </p>
          <TemplateBrowser items={items} selectedKey={item.key} onSelect={pick} favorites={lib.favoriteTemplates} onToggleFavorite={toggleFavoriteTemplate} usage={usage} loading={!hydrated} pricing={pricing} />
          {paid && hydrated && <UnlockChoicePanel name={item.name} price={itemPrice.price ?? 0} defaultName={defaultItem.name} value={unlock} onChange={setUnlock} error={unlockTried && !unlock.mode} />}
        </div>
      )}

      {step === "content" && (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)]">
          <div className="flex flex-col gap-5 rounded-2xl border border-studio-line bg-studio-surface p-5 sm:p-6">
            <p className="text-sm text-studio-ink-2">The name on the card is the client’s name in Clients. Email and mobile here are optional.</p>
            <Field id="nc-card-name" label="Name on the card" error={contentTried && !cardName.trim() ? "The card needs a name." : null}>
              {(p) => <Input id={p.id} aria-describedby={p.describedBy} invalid={p.invalid} value={cardName} onChange={(e) => setStarter({ ...starter, name: e.target.value })} placeholder="The name people will see" />}
            </Field>
            <Field id="nc-title" label="Title or position" optional>
              {(p) => <Input id={p.id} value={starter.title} onChange={(e) => setStarter({ ...starter, title: e.target.value })} placeholder="e.g. Licensed Real Estate Broker" />}
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="nc-card-phone" label="Phone on the card" optional error={cardPhoneCheck.ok ? null : cardPhoneCheck.message}>
                {(p) => <Input id={p.id} aria-describedby={p.describedBy} invalid={p.invalid} inputMode="tel" className="tabular-nums" value={cardPhone} onChange={(e) => setStarter({ ...starter, phone: e.target.value })} />}
              </Field>
              <Field id="nc-card-email" label="Email on the card" optional error={cardEmailCheck.ok ? null : cardEmailCheck.message}>
                {(p) => <Input id={p.id} aria-describedby={p.describedBy} invalid={p.invalid} type="email" value={cardEmail} onChange={(e) => setStarter({ ...starter, email: e.target.value })} />}
              </Field>
            </div>
            <Field id="nc-card-company" label="Company on the card" optional>
              {(p) => <Input id={p.id} value={cardCompany} onChange={(e) => setStarter({ ...starter, company: e.target.value })} />}
            </Field>

            <div className="flex flex-col gap-1 border-t border-studio-line pt-5">
              <p className="text-sm font-semibold">Photos</p>
              <p className="text-2xs text-studio-ink-3">JPG, PNG or WebP, up to 15 MB. Or leave them for the client.</p>
            </div>
            <UploadSlot cardId={newCardId} kind="agent-photo" label="Client’s photo" url={media.agentPhotoUrl} onChange={(u) => setMedia((m) => ({ ...m, agentPhotoUrl: u }))} />
            <UploadSlot cardId={newCardId} kind="background-photo" label="Cover photo" url={media.backgroundPhotoUrl} onChange={(u) => setMedia((m) => ({ ...m, backgroundPhotoUrl: u }))} wide />
            <UploadSlot cardId={newCardId} kind="logo" label="Logo" url={media.logoUrl} onChange={(u) => setMedia((m) => ({ ...m, logoUrl: u }))} accept="image/*" />
          </div>
          <div className="hidden min-h-[640px] flex-col items-center gap-3 rounded-2xl bg-studio-sunken p-6 lg:flex">
            <p className="self-start text-2xs font-semibold text-studio-ink-3">
              Preview · {cardItem.name}
            </p>
            <DevicePreview device="phone">
              <CardRenderer bundle={previewBundle} mode="preview" viewportHeight="844px" />
            </DevicePreview>
          </div>
        </div>
      )}

      {step === "share" && (
        <div className="flex max-w-xl flex-col gap-6">
          {!view ? (
            <div className="flex flex-col gap-4 rounded-2xl border border-studio-line bg-studio-surface p-5 sm:p-6">
              <p className="text-sm text-studio-ink-2">Create the card and publish it. It is added to Clients, and you get a link they can open.</p>
              <Button variant="primary" size="lg" loading={making} disabled={making} onClick={() => void createViewable()}>
                {making ? "Creating the card" : "Create the card"}
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-3 rounded-2xl border border-studio-line bg-studio-surface p-5 sm:p-6">
              <p className="text-sm font-semibold">This card is in Clients</p>
              <p className="text-sm text-studio-ink-2">Send this link so they can look at it. The new card is finished.</p>
              <p className="truncate rounded-lg bg-studio-sunken px-3 py-2 text-sm tabular-nums">{publicCardUrl(view.slug).replace(/^https?:\/\//, "")}</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="lg"
                  onClick={() => {
                    const url = publicCardUrl(view.slug);
                    void navigator.clipboard.writeText(url).then(
                      () => toast.success("Link copied"),
                      () => toast.error("Couldn’t copy the link", { description: url }),
                    );
                  }}
                  icon={<Link2 aria-hidden className="size-4" />}
                >
                  Copy view link
                </Button>
                <LinkButton href={`/c/${view.slug}`} target="_blank" size="lg">
                  Open the card
                </LinkButton>
                <LinkButton href="/admin/clients" size="lg">
                  Open Clients
                </LinkButton>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Back / Next */}
      {step !== "share" ? (
        <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 border-t border-studio-line bg-studio-bg/95 px-4 py-3 backdrop-blur sm:px-6 lg:left-60 lg:px-10">
          {index > 0 ? (
            <Button size="lg" onClick={back} icon={<ArrowLeft aria-hidden className="size-4" />}>
              Back
            </Button>
          ) : (
            <span />
          )}
          <div className="flex min-w-0 items-center gap-3">
            {step === "template" && (
              <p className="hidden min-w-0 flex-col text-sm leading-tight text-studio-ink-2 sm:flex md:block md:truncate">
                <span className="truncate">
                  <span className="font-semibold text-studio-ink">{item.name}</span> · {paid ? formatPeso(itemPrice.price ?? 0) : itemPrice.isDefault ? "Free · Default" : "Free"}
                </span>
                {paid && (
                  <span className="truncate text-2xs md:text-sm">
                    <span className="md:hidden"> </span>
                    <span className="hidden md:inline"> · </span>
                    {unlock.mode === "unlock" ? (unlock.how === "paid" ? "Unlock now, paid" : "Unlock now, comped") : unlock.mode === "default" ? "Start on Default" : "Choose below the grid"}
                  </span>
                )}
              </p>
            )}
            <Button variant="primary" size="lg" onClick={next} disabled={step === "template" && !hydrated}>
              {step === "template" ? "Use this template" : "Next: share the card"}
              <ArrowRight aria-hidden className="size-4" />
            </Button>
          </div>
        </div>
      ) : (
        <div>
          <Button size="lg" onClick={back} disabled={!!view} icon={<ArrowLeft aria-hidden className="size-4" />}>
            Back
          </Button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Pieces */

type UnlockChoice = { mode: "unlock" | "default" | null; how: "paid" | "comp"; reference: string; reason: string };

/** Shown under the grid when the picked template is paid. Nothing is preselected: it's a money decision. */
function UnlockChoicePanel({ name, price, defaultName, value, onChange, error }: { name: string; price: number; defaultName: string; value: UnlockChoice; onChange: (v: UnlockChoice) => void; error: boolean }) {
  const set = (p: Partial<UnlockChoice>) => onChange({ ...value, ...p });
  return (
    <fieldset aria-describedby={error ? "nc-unlock-err" : undefined} className="flex max-w-2xl flex-col gap-2.5 rounded-2xl border border-studio-line bg-studio-surface p-4 sm:p-5">
      <legend className="sr-only">{name} is a paid template</legend>
      <p aria-hidden className="flex flex-wrap items-center gap-2 text-sm font-semibold">
        {name} is a paid template
        <AccessBadge state="locked" pricing={{ templateId: name, tier: "paid", price, isDefault: false }} admin />
      </p>
      {error && (
        <p id="nc-unlock-err" role="alert" className="flex items-center gap-1.5 text-2xs font-medium text-studio-danger-ink">
          <CircleAlert aria-hidden className="size-3.5" />
          Choose one to continue.
        </p>
      )}
      <ChoiceRow id="nc-unlock-now" name="nc-unlock" checked={value.mode === "unlock"} onSelect={() => set({ mode: "unlock" })} title={`Unlock ${name} now`} body={`The card starts on ${name}. ${formatPeso(price)}, one time, for this card.`} />
      {value.mode === "unlock" && (
        <div className="ml-4 flex flex-col gap-3 border-l-2 border-studio-line pl-4 sm:ml-6">
          <div role="radiogroup" aria-label="How it’s unlocked" className="grid gap-2 sm:grid-cols-2">
            <SmallChoice checked={value.how === "paid"} onSelect={() => set({ how: "paid" })} icon={<Wallet aria-hidden className="size-4" />} label="Paid upfront" />
            <SmallChoice checked={value.how === "comp"} onSelect={() => set({ how: "comp" })} icon={<Gift aria-hidden className="size-4" />} label="Comp it (free)" />
          </div>
          {value.how === "paid" ? (
            <Field label="Payment reference" optional hint="GCash, Maya or bank reference number, for your records.">
              {(p) => <Input id={p.id} aria-describedby={p.describedBy} value={value.reference} onChange={(e) => set({ reference: e.target.value })} placeholder="e.g. GCash 7781 2203 9915" />}
            </Field>
          ) : (
            <Field label="Reason" optional hint="Kept in the client’s history.">
              {(p) => <Input id={p.id} aria-describedby={p.describedBy} value={value.reason} onChange={(e) => set({ reason: e.target.value })} placeholder="e.g. Launch promo, VIP client" />}
            </Field>
          )}
        </div>
      )}
      <ChoiceRow name="nc-unlock" checked={value.mode === "default"} onSelect={() => set({ mode: "default" })} title={`Start on ${defaultName}`} body={`Free. The client can request ${name} later from their portal.`} />
    </fieldset>
  );
}

function ChoiceRow({ id, name, checked, onSelect, title, body }: { id?: string; name: string; checked: boolean; onSelect: () => void; title: string; body: string }) {
  return (
    <label
      className={cn(
        "flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-[border-color,box-shadow] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-studio-focus",
        checked ? "border-studio-action shadow-[0_0_0_1px_var(--studio-action)]" : "border-studio-line hover:border-studio-line-strong",
      )}
    >
      <input id={id} type="radio" name={name} checked={checked} onChange={onSelect} className="mt-0.5 size-[18px] shrink-0 accent-[var(--studio-action)]" />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-semibold">{title}</span>
        <span className="text-2xs text-studio-ink-3">{body}</span>
      </span>
    </label>
  );
}

function SmallChoice({ checked, onSelect, icon, label }: { checked: boolean; onSelect: () => void; icon: ReactNode; label: string }) {
  return (
    <label
      className={cn(
        "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border px-3 text-sm font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-studio-focus",
        checked ? "border-studio-action bg-studio-action-soft text-studio-action-ink" : "border-studio-line-strong text-studio-ink-2 hover:border-studio-ink-3",
      )}
    >
      <input type="radio" name="nc-unlock-how" checked={checked} onChange={onSelect} className="sr-only" />
      {icon}
      {label}
      {checked && <Check aria-hidden className="ml-auto size-4" strokeWidth={2.5} />}
    </label>
  );
}

function Stepper({ index, reached, onGo }: { index: number; reached: number; onGo: (s: Step) => void }) {
  return (
    <nav aria-label="Progress" className="flex flex-col gap-3">
      <p className="text-sm text-studio-ink-3 sm:hidden">
        Step {index + 1} of {STEPS.length}
      </p>
      <div aria-hidden className="h-1 overflow-hidden rounded-full bg-studio-line sm:hidden">
        <div className="h-full rounded-full bg-studio-action transition-[width] duration-300" style={{ width: `${((index + 1) / STEPS.length) * 100}%` }} />
      </div>
      <ol className="flex gap-1.5 sm:gap-2">
        {STEPS.map((s, i) => {
          const done = i < index;
          const current = i === index;
          const reachable = i <= reached && !current;
          const body = (
            <>
              <span
                className={cn(
                  "inline-flex size-7 shrink-0 items-center justify-center rounded-full text-2xs font-semibold tabular-nums",
                  current ? "bg-studio-action text-studio-on-action" : done ? "bg-studio-action-soft text-studio-action-ink" : "border border-studio-line-strong text-studio-ink-3",
                )}
              >
                {done ? <Check aria-hidden className="size-3.5" strokeWidth={3} /> : i + 1}
              </span>
              <span className={cn("hidden truncate text-sm sm:inline", current ? "font-semibold text-studio-ink" : "text-studio-ink-2")}>{s.label}</span>
              <span className="sr-only sm:hidden">{s.label}</span>
              {done && <span className="sr-only">, done</span>}
            </>
          );
          return (
            <li key={s.id} aria-current={current ? "step" : undefined} className="min-w-0 flex-1">
              <div className={cn("h-1 rounded-full max-sm:hidden", i <= index ? "bg-studio-action" : "bg-studio-line")} />
              {reachable ? (
                <button type="button" onClick={() => onGo(s.id)} className="flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg pt-1.5 text-left hover:text-studio-ink">
                  {body}
                </button>
              ) : (
                <div className="flex min-h-11 min-w-0 items-center gap-2 pt-1.5">{body}</div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function UploadSlot({ cardId, kind, label, url, onChange, wide, accept = "image/*" }: { cardId: string; kind: UploadKind; label: string; url?: string; onChange: (url: string | undefined) => void; wide?: boolean; accept?: string }) {
  const upload = useCallback((f: File, p: (n: number) => void, signal: AbortSignal) => uploadImage(f, kind, p, { cardId, signal }), [kind, cardId]);
  const done = useCallback((d: { url: string }) => onChange(d.url), [onChange]);
  const q = useUploadQueue(upload, done);

  if (url) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-studio-line p-2.5">
        <img src={url} alt="" className={cn("shrink-0 rounded-lg bg-studio-raised object-cover", wide ? "h-14 w-24" : "size-14", kind === "logo" && "object-contain p-1")} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{label}</span>
          <span className="block text-2xs text-studio-success">Added</span>
        </span>
        <Button variant="danger-ghost" onClick={() => onChange(undefined)} icon={<Trash2 aria-hidden className="size-4" />} aria-label={`Remove ${label.toLowerCase()}`} className="h-11">
          Remove
        </Button>
      </div>
    );
  }
  return <Dropzone accept={accept} onFiles={q.add} title={label} hint="Optional" items={q.items} onRetry={q.retry} onDismiss={q.dismiss} compact />;
}

