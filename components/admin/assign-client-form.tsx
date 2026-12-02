"use client";

import { useState } from "react";
import { assignClientToCard, type Assigned } from "@/lib/services/clients";
import type { CardPermissions } from "@/lib/types";
import { validateEmail, validatePhone, validateRequired } from "@/lib/validate";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { useEditor } from "./editor/editor-context";

const DEFAULT_PERMISSIONS: CardPermissions = { clientCanPublish: false, requireReview: true };

/** The name, email, mobile and company collected once the client has agreed to the card. */
export function AssignClientForm({
  cardId,
  permissions = DEFAULT_PERMISSIONS,
  unlock,
  onDone,
  submitLabel = "Save their details",
}: {
  cardId: string;
  permissions?: CardPermissions;
  unlock?: { paid: boolean; reference?: string; reason?: string };
  onDone: (assigned: Assigned) => void;
  submitLabel?: string;
}) {
  const toast = useToast();
  const [client, setClient] = useState({ name: "", email: "", phone: "", company: "" });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const checks = {
    name: validateRequired(client.name, "The client’s name"),
    email: client.email.trim() ? validateEmail(client.email) : ({ ok: false, message: "Add the client’s email. The invite goes there." } as const),
    phone: validatePhone(client.phone),
  };
  const err = (k: keyof typeof checks) => ((touched[k] || tried) && !checks[k].ok ? (checks[k] as { message: string }).message : null);

  async function submit() {
    setTried(true);
    const first = (["name", "email", "phone"] as const).find((k) => !checks[k].ok);
    if (first) {
      document.getElementById(`ac-${first}`)?.focus();
      return;
    }
    setBusy(true);
    const res = await assignClientToCard({
      cardId,
      client: {
        name: client.name.trim(),
        email: client.email.trim(),
        phone: checks.phone.ok ? checks.phone.value || undefined : undefined,
        company: client.company.trim() || undefined,
      },
      permissions,
      unlock,
    });
    setBusy(false);
    if (!res.ok) {
      toast.error("Their details didn’t save", { description: res.error });
      return;
    }
    onDone(res.data);
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="flex flex-col gap-5"
    >
      <p className="text-sm text-studio-ink-2">When they agree, add their details. The invite goes to their email, and nothing is sent until you send it.</p>
      <Field id="ac-name" label="Client’s full name" error={err("name")}>
        {(p) => (
          <Input id={p.id} aria-describedby={p.describedBy} invalid={p.invalid} autoComplete="off" value={client.name} onChange={(e) => setClient({ ...client, name: e.target.value })} onBlur={() => setTouched({ ...touched, name: true })} placeholder="e.g. Carmela Reyes-Tan" />
        )}
      </Field>
      <Field id="ac-email" label="Email" error={err("email")} hint="The invite link is sent here. It’s also how they sign in.">
        {(p) => (
          <Input id={p.id} aria-describedby={p.describedBy} invalid={p.invalid} type="email" autoComplete="off" value={client.email} onChange={(e) => setClient({ ...client, email: e.target.value })} onBlur={() => setTouched({ ...touched, email: true })} placeholder="name@company.ph" />
        )}
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="ac-phone" label="Mobile number" optional error={err("phone")}>
          {(p) => (
            <Input
              id={p.id}
              aria-describedby={p.describedBy}
              invalid={p.invalid}
              inputMode="tel"
              autoComplete="off"
              value={client.phone}
              onChange={(e) => setClient({ ...client, phone: e.target.value })}
              onBlur={() => setTouched({ ...touched, phone: true })}
              placeholder="0917 555 0142"
              className="tabular-nums"
            />
          )}
        </Field>
        <Field id="ac-company" label="Company" optional>
          {(p) => <Input id={p.id} autoComplete="off" value={client.company} onChange={(e) => setClient({ ...client, company: e.target.value })} placeholder="e.g. Tan & Ocampo Realty" />}
        </Field>
      </div>
      <Button type="submit" variant="primary" size="lg" loading={busy} disabled={busy}>
        {busy ? "Saving" : submitLabel}
      </Button>
    </form>
  );
}

/** On a card with no client yet: the details wait until the client agrees. */
export function AgreeToCardBanner() {
  const { card, role } = useEditor();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  if (role !== "admin" || card.clientId) return null;
  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-studio-line bg-studio-surface px-3 py-2.5 sm:px-4">
        <p className="text-sm text-studio-ink-2">This card can be viewed now. Add their name and email when they agree.</p>
        <Button size="sm" variant="primary" onClick={() => setOpen(true)}>
          Add their details
        </Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen} title="They agreed" description="Add the client so you can send their invite.">
        <AssignClientForm
          cardId={card.id}
          permissions={card.permissions ?? DEFAULT_PERMISSIONS}
          submitLabel="Add them to this card"
          onDone={(assigned) => {
            setOpen(false);
            toast.success(`${assigned.name} is on this card`, { description: "Send the invite from Clients whenever you’re ready." });
          }}
        />
      </Dialog>
    </>
  );
}
