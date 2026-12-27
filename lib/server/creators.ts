import { creatorCode } from "../referral";
import { findDispute, findInvoice, invoiceOfPayment, refundsOf } from "./stripe";
import type { Invoice } from "./stripe";
import { db } from "./supabase";

/**
 * The creator ledger (creator_attributions). Every payment by somebody a creator sent, and every refund or lost
 * dispute of one, becomes one line that is never changed. The line's key is Stripe's own id, so events
 * that arrive twice or out of order can't count twice. Amounts are read from Stripe, not from the event.
 */
interface Entry {
  source: string;
  kind: "conversion" | "renewal" | "refund" | "dispute";
  code: string;
  invoice: string;
  subscription: string | null;
  cents: number;
  currency: string;
  livemode: boolean;
  at: number;
}

const add = (entry: Entry) => db<boolean>("log_creator_entry", { p_entry: entry });
const orThrow = <T,>(found: T | "unreachable"): T => {
  if (found === "unreachable") throw new Error("Stripe could not be reached for the creator ledger");
  return found;
};

/** Writes down a paid invoice. Null when no creator is involved. */
async function logPayment(invoiceId: string): Promise<(Invoice & { code: string }) | null> {
  const invoice = orThrow(await findInvoice(invoiceId));
  const code = creatorCode(invoice?.creator);
  if (!invoice || !code || invoice.status !== "paid" || invoice.cents <= 0) return null;
  await add({
    source: invoice.id, kind: invoice.first ? "conversion" : "renewal", code, invoice: invoice.id,
    subscription: invoice.subscription, cents: invoice.cents, currency: invoice.currency, livemode: invoice.livemode, at: invoice.paidAt,
  });
  return { ...invoice, code };
}

/** Takes money that went back to the buyer off the creator's total. */
async function logReturns(kind: "refund" | "dispute", payment: string | null, items: { id: string; cents: number; at: number }[]) {
  if (!payment || !items.length) return;
  const invoiceId = orThrow(await invoiceOfPayment(payment));
  // Logged first in case the refund's event overtook the payment's.
  const paid = invoiceId ? await logPayment(invoiceId) : null;
  if (!paid) return;
  for (const { id, cents, at } of items) {
    await add({
      source: id, kind, code: paid.code, invoice: paid.id, subscription: paid.subscription,
      cents: -cents, currency: paid.currency, livemode: paid.livemode, at,
    });
  }
}

/** Updates the ledger for one signed event. False asks Stripe to send the event again later. */
export async function applyCreatorEvent(event: unknown): Promise<boolean> {
  const e = event as { type?: unknown; data?: { object?: Record<string, unknown> | null } | null } | null;
  const object = e?.data?.object;
  if (!object || typeof object !== "object") return true;
  const id = String(object.id);
  try {
    if (e.type === "checkout.session.completed") {
      const sent = (object.metadata as { creator_code?: unknown } | null | undefined)?.creator_code;
      if (creatorCode(sent) && typeof object.invoice === "string") await logPayment(object.invoice);
    } else if (e.type === "invoice.paid") {
      await logPayment(id);
    } else if (e.type === "charge.refunded") {
      const refunds = orThrow(await refundsOf(id));
      await logReturns("refund", refunds[0]?.payment ?? null, refunds);
    } else if (e.type === "charge.dispute.closed") {
      const dispute = orThrow(await findDispute(id));
      if (dispute?.lost) await logReturns("dispute", dispute.payment, [dispute]);
    }
    return true;
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not update the creator ledger");
    return false;
  }
}
