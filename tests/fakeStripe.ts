type Fields = Record<string, unknown>;
export interface FakeSubscription extends Fields {
  id: string; status: string; customer: string; livemode: boolean;
  metadata: Record<string, string>; items: { data: { current_period_start: number }[] };
}
interface FakeSession extends Fields { id: string; status: string; payment_status: string; url: string | null; metadata: Record<string, string>; subscription: string | null }

/** Shared, so no two tests use the same id. */
let ids = 0;
export const nowSeconds = () => Math.floor(Date.now() / 1000);

/** Just enough of Stripe, in memory. */
export class FakeStripe {
  down = false;
  /** Pretends the subscription is locked by another request. */
  locked = false;
  noPortalFlow = false;
  subs = new Map<string, FakeSubscription>();
  sessions = new Map<string, FakeSession>();
  sent: { path: string; form: URLSearchParams | null }[] = [];
  /** Idempotency keys. Stripe forgets them after a day. */
  used = new Set<string>();
  /** The next answer to a counter update gets lost on the way back. */
  loseReply = false;
  private created = new Map<string, { form: string; reply: object }>();
  private pending = new Map<string, Record<string, string>>();


  addSub(change: Partial<FakeSubscription> = {}): FakeSubscription {
    const id = `sub_fake${++ids}`;
    const sub: FakeSubscription = {
      id, status: "active", customer: "cus_1", livemode: false,
      items: { data: [{ current_period_start: nowSeconds() }] }, ...change, metadata: { product: "autopilot30", ...change.metadata },
    };
    this.subs.set(sub.id, sub);
    return sub;
  }

  /** The buyer pays on Stripe's page. */
  pay(id: string): FakeSubscription {
    const s = this.sessions.get(id)!;
    if (s.status !== "open") throw new Error("This page can no longer be paid");
    const sub = this.addSub({ metadata: this.pending.get(id)!, customer: s.customer as string });
    Object.assign(s, { status: "complete", payment_status: "paid", url: null, subscription: sub.id });
    return sub;
  }

  lastSession = () => [...this.sessions.values()].at(-1)!;
  count = (path: string) => this.sent.filter((s) => s.form && s.path === path).length;

  fetch = async (input: string, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(input);
    const path = url.pathname.replace("/v1/", "");
    const form = (init.body as URLSearchParams | undefined) ?? null;
    this.sent.push({ path, form });
    if (this.down) return Response.json({}, { status: 500 });
    // As in the real API since version 2026-09-30.
    if (form && [...form.keys()].some((k) => k.startsWith("payment_method_types"))) return Response.json({}, { status: 400 });
    const createKey = form && (path === "customers" || path === "checkout/sessions") ? new Headers(init.headers).get("Idempotency-Key") : null;
    if (createKey) {
      const made = this.created.get(createKey);
      if (made) return made.form === String(form) ? Response.json(made.reply) : Response.json({ error: { type: "idempotency_error" } }, { status: 400 });
    }
    const keep = (reply: object) => { if (createKey) this.created.set(createKey, { form: String(form), reply: { ...reply } }); return Response.json(reply); };
    const none = Response.json({}, { status: 404 });

    if (path === "subscriptions/search") {
      const code = /"restore"\]:"(\w+)"/.exec(url.searchParams.get("query")!)?.[1];
      return Response.json({ data: [...this.subs.values()].filter((s) => s.metadata.restore === code) });
    }
    if (path === "customers") return keep({ id: `cus_${++ids}` });
    if (path === "billing_portal/sessions") {
      if (this.noPortalFlow && form!.has("flow_data[type]")) return Response.json({}, { status: 400 });
      return Response.json({ id: "bps_1", url: `https://billing.stripe.com/p/${form!.has("flow_data[type]") ? "cancel" : "home"}` });
    }
    if (path === "checkout/sessions") {
      const id = `cs_test_abcdefghij${++ids}`;
      const pick = (start: string) => Object.fromEntries([...form!].filter(([k]) => k.startsWith(start)).map(([k, v]) => [k.slice(start.length, -1), v]));
      this.pending.set(id, pick("subscription_data[metadata]["));
      const session: FakeSession = {
        id, mode: form!.get("mode"), status: "open", payment_status: "unpaid", url: `https://checkout.stripe.com/c/${id}`,
        customer: form!.get("customer"), metadata: pick("metadata["), subscription: null,
      };
      this.sessions.set(id, session);
      return keep(session);
    }
    const [, kind, id, action] = /^(checkout\/sessions|subscriptions)\/(\w+)(?:\/(\w+))?$/.exec(path) ?? [];
    if (kind === "checkout/sessions") {
      const s = this.sessions.get(id);
      if (!s) return none;
      if (action === "expire") {
        if (s.status !== "open") return Response.json({}, { status: 400 });
        Object.assign(s, { status: "expired", url: null });
      }
      return Response.json({ ...s, subscription: s.subscription && this.subs.get(s.subscription) });
    }
    const sub = this.subs.get(id);
    if (!sub) return none;
    if (!form) return Response.json(sub);
    if (this.locked) return Response.json({}, { status: 429 });
    const key = new Headers(init.headers).get("Idempotency-Key")!;
    const repeat = this.used.has(key);
    this.used.add(key);
    await new Promise((r) => setTimeout(r, 5));
    if (!repeat) for (const [k, v] of form) sub.metadata = { ...sub.metadata, [k.slice(9, -1)]: v };
    if (this.loseReply) { this.loseReply = false; throw new TypeError("connection lost"); }
    return Response.json(sub, { headers: repeat ? { "Idempotent-Replayed": "true" } : {} });
  };
}
