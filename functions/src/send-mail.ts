import "./setup";
/**
 * Sends the emails queued in mail/{id} (queueMail) over SMTP. Our own
 * replacement for the "Trigger Email" extension (Firebase Extensions shut
 * down on 31 March 2027); same document shape, so the rest of the code is unchanged.
 *
 * Settings (functions/.env.<project>):
 *   MAIL_ENABLED=true           the switch; without it, mail stays queued and nothing is sent
 *   SMTP_HOST, SMTP_PORT        smtp.gmail.com / 465 (Gmail), smtp.resend.com / 465 (Resend)
 *   SMTP_USER                   the Gmail address, or "resend"
 *   MAIL_FROM                   e.g. Tapik <tapik.cards@gmail.com>; Gmail only sends as its own address
 * Secret (never in git):  firebase functions:secrets:set SMTP_PASSWORD
 *   a Gmail App Password, or a Resend API key.
 *
 * Each document records what happened in `delivery` (PROCESSING → SUCCESS / ERROR),
 * and a document is only ever claimed once, so a retried trigger never sends twice.
 * `eraseAfterSend` (card contact-form messages): once sent or failed, the addresses and the
 * message are deleted in the same write, so only the delivery record stays. Nothing retries a
 * failed send, so keeping the text would only keep a client's lead in our database.
 */
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { logger } from "firebase-functions";
import { defineSecret, defineString } from "firebase-functions/params";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import nodemailer, { type Transporter } from "nodemailer";
import { isEmulator } from "./params";
import { BRAND } from "@/lib/brand";

const SMTP_PASSWORD = defineSecret("SMTP_PASSWORD");
const SMTP_HOST = defineString("SMTP_HOST", { default: "smtp.gmail.com" });
const SMTP_PORT = defineString("SMTP_PORT", { default: "465" });
const SMTP_USER = defineString("SMTP_USER", { default: "" });
const MAIL_FROM = defineString("MAIL_FROM", { default: "" });

type MailDoc = {
  to: string;
  replyTo?: string;
  message: { subject: string; text: string; html: string; attachments?: { storagePath: string; filename: string; contentType: string; cid?: string }[] };
  delivery?: { state: string };
  eraseAfterSend?: boolean;
};

/** What `eraseAfterSend` removes: everything that names or quotes the people involved. */
const ERASE = { to: FieldValue.delete(), replyTo: FieldValue.delete(), message: FieldValue.delete() };
/** Card media bucket: attachments (e.g. the payment QR) are read from here, never from a public URL. */
const MEDIA_BUCKET = "tapik-ph-media";

let transport: Transporter | null = null;
function smtp(): Transporter {
  const port = Number(SMTP_PORT.value()) || 465;
  transport ??= nodemailer.createTransport({
    host: SMTP_HOST.value(),
    port,
    secure: port === 465,
    auth: { user: SMTP_USER.value(), pass: SMTP_PASSWORD.value() },
  });
  return transport;
}

export const sendMail = onDocumentCreated({ document: "mail/{id}", secrets: [SMTP_PASSWORD], retry: false }, async (event) => {
  // The emulators print queued mail to the log instead (queueMail).
  if (isEmulator || process.env.MAIL_ENABLED !== "true") return;
  const ref = event.data?.ref;
  if (!ref) return;

  // Claim it: only one run ever sends a given document.
  const mail = await getFirestore().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const d = snap.data() as MailDoc | undefined;
    if (!d || d.delivery) return null;
    tx.update(ref, { delivery: { state: "PROCESSING", startTime: new Date(), attempts: 1 } });
    return d;
  });
  if (!mail) return;

  try {
    const attachments = await Promise.all(
      (mail.message.attachments ?? []).map(async (a) => {
        const [content] = await getStorage().bucket(MEDIA_BUCKET).file(a.storagePath).download();
        return { filename: a.filename, content, contentType: a.contentType, ...(a.cid ? { cid: a.cid } : {}) };
      }),
    );
    const info = await smtp().sendMail({
      from: MAIL_FROM.value() || SMTP_USER.value(),
      to: mail.to,
      // Replies land in the business inbox (owner's call, 2026-12-08), whatever sends the mail.
      // Only an email that names its own reply address differs: a new message's notification
      // replies to the customer who wrote it (lib/inquiry-mail.ts).
      replyTo: mail.replyTo || BRAND.supportEmail,
      subject: mail.message.subject,
      text: mail.message.text,
      html: mail.message.html,
      ...(attachments.length ? { attachments } : {}),
    });
    await ref.update({ "delivery.state": "SUCCESS", "delivery.endTime": new Date(), "delivery.messageId": info.messageId ?? null, ...(mail.eraseAfterSend ? ERASE : {}) });
    logger.info("mail sent", { id: event.params.id });
  } catch (e) {
    // Logs carry no address, body or link: the error message only.
    const error = e instanceof Error ? e.message : String(e);
    // SMTP errors can quote the recipient's address: an erased email keeps the error without it.
    const kept = mail.eraseAfterSend ? error.replace(/[^\s<>"'@]+@[^\s<>"'@]+/g, "[address]") : error;
    await ref.update({ "delivery.state": "ERROR", "delivery.endTime": new Date(), "delivery.error": kept.slice(0, 500), ...(mail.eraseAfterSend ? ERASE : {}) });
    logger.error("mail failed", { id: event.params.id, error: kept });
  }
});
