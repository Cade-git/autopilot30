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
  noExpire = false;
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
      return Response.json({ id: "bps_1", url: "https://billing.stripe.com/p/home" });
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
    if (method === "POST") {
      // As in the real API: a subscription that is over can't be changed any more.
      if (sub.status === "canceled") return Response.json({}, { status: 400 });
      if (form!.has("cancel_at_period_end")) {
        sub.cancel_at_period_end = form!.get("cancel_at_period_end") === "true";
        sub.cancel_at = sub.cancel_at_period_end ? sub.items.data[0].current_period_end : null;
      }
    }
    return Response.json(sub);
  };
}
