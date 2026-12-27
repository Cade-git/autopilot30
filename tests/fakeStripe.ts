/** An in-memory Stripe with only the parts the app uses. */
export interface FakeSub {
  id: string;
  status: string;
  created: number;
  customer: string;
  cancel_at?: number | null;
  cancel_at_period_end?: boolean;
  metadata: Record<string, string>;
  items: { data: { current_period_start: number; current_period_end: number; price: { id: string } }[] };
}
interface FakeSession {
  id: string;
  status: string;
  url: string | null;
  customer: string;
  price: string;
  metadata: Record<string, string>;
  subMetadata: Record<string, string>;
}

let ids = 0; // never reused
export const nowSeconds = () => Math.floor(Date.now() / 1000);

export class FakeStripe {
  sessions = new Map<string, FakeSession>();
  subs = new Map<string, FakeSub>();
  /** Every request, for checking what we send. */
  sent: { method: string; path: string; form: URLSearchParams | null }[] = [];
  down = false;
  /** Stripe refuses the cancel deep link for a subscription that is already cancelled. */
  noPortalFlow = false;
  noExpire = false;
  invoices = new Map<string, Record<string, unknown> & { id: string; amount_paid: number; payment: string }>();
  refunds: { id: string; charge: string; payment_intent: string; amount: number; created: number; status: string }[] = [];
  disputes = new Map<string, object>();
  private created = new Map<string, { form: string; reply: object }>();

  addSub(change: Partial<FakeSub> = {}): FakeSub {
    const sub: FakeSub = {
      id: `sub_${++ids}`, status: "active", created: nowSeconds() + ids, customer: "cus_other", metadata: { product: "autopilot30" },
      items: { data: [{ current_period_start: nowSeconds(), current_period_end: nowSeconds() + 365 * 86_400, price: { id: "price_year" } }] },
      ...change,
    };
    this.subs.set(sub.id, sub);
    return sub;
  }
  lastSession = () => [...this.sessions.values()].at(-1)!;
  /** The buyer enters a card on the newest payment page. */
  pay(id = this.lastSession().id): FakeSub {
    const s = this.sessions.get(id)!;
    if (s.status !== "open") throw new Error("This page can't be paid");
    s.status = "complete";
    s.url = null;
    const sub = this.addSub({ customer: s.customer, metadata: s.subMetadata });
    sub.items.data[0].price.id = s.price;
    return sub;
  }

  /** Charges a subscription, as the first payment does and every renewal. */
  bill(sub: FakeSub, reason = "subscription_create", amount_paid = 3999) {
    const id = `in_${++ids}`;
    const invoice = {
      id, status: "paid", billing_reason: reason, amount_paid, currency: "usd", livemode: true, created: nowSeconds(), payment: `pi_${ids}`,
      status_transitions: { paid_at: nowSeconds() }, parent: { type: "subscription_details", subscription_details: { subscription: sub.id, metadata: { ...sub.metadata } } },
    };
    this.invoices.set(id, invoice);
    return invoice;
  }
  /** The buyer gets money back; returns the charge. */
  refund(invoice: { payment: string }, amount: number, status = "succeeded"): string {
    const charge = invoice.payment.replace("pi_", "ch_");
    this.refunds.push({ id: `re_${++ids}`, charge, payment_intent: invoice.payment, amount, created: nowSeconds(), status });
    return charge;
  }
  dispute(invoice: { payment: string }, amount: number, status: string): string {
    const id = `du_${++ids}`;
    this.disputes.set(id, { id, amount, created: nowSeconds(), status, payment_intent: invoice.payment });
    return id;
  }

  fetch = async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(input as string);
    const path = url.pathname.replace("/v1/", "");
    const method = init.method ?? "GET";
    const form = (init.body as URLSearchParams | undefined) ?? null;
    this.sent.push({ method, path, form });
    if (this.down) return Response.json({}, { status: 500 });
    // As in the real API since version 2026-09-30.
    if (form && [...form.keys()].some((k) => k.startsWith("payment_method_types"))) return Response.json({}, { status: 400 });
    const key = method === "POST" ? new Headers(init.headers).get("Idempotency-Key") : null;
    const made = key && this.created.get(key);
    if (made) return made.form === String(form) ? Response.json(made.reply) : Response.json({ error: { type: "idempotency_error" } }, { status: 400 });
    const keep = (reply: object) => { if (key) this.created.set(key, { form: String(form), reply: { ...reply } }); return Response.json(reply); };
    const none = Response.json({}, { status: 404 });

    if (path === "customers") return keep({ id: `cus_${++ids}` });
    if (path === "billing_portal/sessions") {
      if (this.noPortalFlow && form!.has("flow_data[type]")) return Response.json({}, { status: 400 });
      return Response.json({ id: "bps_1", url: `https://billing.stripe.com/p/${form!.has("flow_data[type]") ? "cancel" : "home"}` });
    }
    if (path === "checkout/sessions" && method === "GET") {
      const want = url.searchParams;
      return Response.json({ data: [...this.sessions.values()].filter((s) => s.customer === want.get("customer") && s.status === want.get("status")) });
    }
    if (path === "checkout/sessions") {
      const id = `cs_test_abcdefghij${++ids}`;
      const pick = (start: string) => Object.fromEntries([...form!].filter(([k]) => k.startsWith(start)).map(([k, v]) => [k.slice(start.length, -1), v]));
      const session: FakeSession = {
        id, status: "open", url: `https://checkout.stripe.com/c/${id}`, customer: form!.get("customer")!, price: form!.get("line_items[0][price]")!,
        metadata: pick("metadata["), subMetadata: pick("subscription_data[metadata]["),
      };
      this.sessions.set(id, session);
      return keep(session);
    }
    if (path === "subscriptions") return Response.json({ data: [...this.subs.values()].filter((s) => s.customer === url.searchParams.get("customer")) });
    if (path === "invoice_payments") {
      const payment = url.searchParams.get("payment[payment_intent]");
      if (url.searchParams.get("payment[type]") !== "payment_intent") return Response.json({}, { status: 400 });
      return Response.json({ data: [...this.invoices.values()].filter((i) => i.payment === payment).map((i) => ({ invoice: i.id })) });
    }
    if (path === "refunds") return Response.json({ data: this.refunds.filter((r) => r.charge === url.searchParams.get("charge")) });
    if (path.startsWith("invoices/") || path.startsWith("disputes/")) {
      const [from, one] = path.split("/");
      const found = from === "invoices" ? this.invoices.get(one) : this.disputes.get(one);
      return found ? Response.json(found) : none;
    }
    const [, kind, id, action] = /^(checkout\/sessions|subscriptions)\/(\w+)(?:\/(\w+))?$/.exec(path) ?? [];
    if (kind === "checkout/sessions") {
      const s = this.sessions.get(id);
      if (!s) return none;
      if (action === "expire") {
        if (this.noExpire) return Response.json({}, { status: 500 });
        if (s.status !== "open") return Response.json({}, { status: 400 });
        Object.assign(s, { status: "expired", url: null });
      }
      return Response.json(s);
    }
    const sub = this.subs.get(id);
    if (!sub) return none;
    if (method === "DELETE") sub.status = "canceled";
    return Response.json(sub);
  };
}
