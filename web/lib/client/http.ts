import {
  CalledError,
  type CalledClient,
  type Me,
  type Category,
  type Market,
  type Side,
  type Micro,
} from "@called/core";

const TOKEN_KEY = "called:token";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}
function setToken(t: string | null) {
  try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch {}
}

function qs(o: Record<string, unknown> | undefined): string {
  if (!o) return "";
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** CalledClient over the api/ HTTP service. */
export class HttpClient implements CalledClient {
  constructor(public readonly base: string) {
    this.base = base.replace(/\/$/, "");
  }

  private async req<T>(method: string, path: string, body?: unknown, idempotencyKey?: string): Promise<T> {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const tok = getToken();
    if (tok) headers.Authorization = `Bearer ${tok}`;
    if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
    let res: Response;
    try {
      res = await fetch(`${this.base}${path}`, {
        method,
        headers,
        credentials: "include",
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new CalledError("NETWORK", "Can't reach the CALLED API. Check your connection.", 0);
    }
    const headerToken = res.headers.get("x-session-token");
    if (headerToken) setToken(headerToken);
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    const data = text ? JSON.parse(text) : undefined;
    if (!res.ok) {
      const e = data?.error ?? {};
      throw new CalledError(e.code ?? `HTTP_${res.status}`, e.message ?? res.statusText, res.status);
    }
    return data as T;
  }

  // auth
  getNonce() { return this.req<{ nonce: string }>("GET", "/v1/auth/nonce"); }
  async verify(args: { message: string; signature: string }): Promise<Me> {
    const r = await this.req<Me & { token?: string; me?: Me }>("POST", "/v1/auth/verify", args);
    if (r?.token) setToken(r.token);
    return (r?.me ?? r) as Me;
  }
  async logout() {
    try { await this.req<void>("POST", "/v1/auth/logout"); } finally { setToken(null); }
  }
  async me(): Promise<Me | null> {
    try { return await this.req<Me>("GET", "/v1/me"); }
    catch (e) { if (e instanceof CalledError && (e.status === 401 || e.status === 403)) return null; throw e; }
  }

  // markets
  listMarkets(args?: { category?: Category; q?: string }) { return this.req<Market[]>("GET", `/v1/markets${qs(args)}`); }
  getMarket(id: string) { return this.req<Market>("GET", `/v1/markets/${encodeURIComponent(id)}`); }

  // betting
  quote(args: { marketId: string; side: Side; stake: Micro }) { return this.req<import("@called/core").Quote>("POST", "/v1/quote", args); }
  placeBet(args: Parameters<CalledClient["placeBet"]>[0]) {
    const { idempotencyKey, ...body } = args;
    return this.req<import("@called/core").Position>("POST", "/v1/bets", { ...body, idempotencyKey }, idempotencyKey);
  }
  cashoutQuote(positionId: string) { return this.req<import("@called/core").CashoutQuote>("POST", `/v1/bets/${positionId}/cashout-quote`, {}); }
  cashout(args: Parameters<CalledClient["cashout"]>[0]) {
    const { positionId, idempotencyKey, ...body } = args;
    return this.req<import("@called/core").Position>("POST", `/v1/bets/${positionId}/cashout`, { ...body, idempotencyKey }, idempotencyKey);
  }
  myBets(args?: { status?: "OPEN" | "SETTLED" }) { return this.req<import("@called/core").Position[]>("GET", `/v1/bets${qs(args)}`); }

  // parlays
  quoteParlay(args: Parameters<CalledClient["quoteParlay"]>[0]) { return this.req<import("@called/core").ParlayQuote>("POST", "/v1/parlays/quote", args); }
  placeParlay(args: Parameters<CalledClient["placeParlay"]>[0]) {
    return this.req<import("@called/core").Parlay>("POST", "/v1/parlays", args, args.idempotencyKey);
  }
  myParlays() { return this.req<import("@called/core").Parlay[]>("GET", "/v1/parlays"); }

  // social
  leaderboard(args?: { limit?: number }) { return this.req<import("@called/core").LeaderRow[]>("GET", `/v1/leaderboard${qs(args)}`); }
  feed(args?: { limit?: number }) { return this.req<import("@called/core").FeedItem[]>("GET", `/v1/feed${qs(args)}`); }
  async follow(userId: string) { await this.req<void>("POST", `/v1/follow/${userId}`, {}); }
  async unfollow(userId: string) { await this.req<void>("DELETE", `/v1/follow/${userId}`); }
  following() { return this.req<import("@called/core").PublicUser[]>("GET", "/v1/following"); }
  notifications() { return this.req<import("@called/core").Notification[]>("GET", "/v1/notifications"); }
  async markNotificationsRead() { await this.req<void>("POST", "/v1/notifications/read", {}); }

  // wallet
  depositInfo() { return this.req<import("@called/core").DepositInfo>("GET", "/v1/wallet/deposit-info"); }
  ledger() { return this.req<import("@called/core").LedgerEntry[]>("GET", "/v1/wallet/ledger"); }
  requestWithdrawal(args: Parameters<CalledClient["requestWithdrawal"]>[0]) {
    return this.req<import("@called/core").Withdrawal>("POST", "/v1/wallet/withdraw", args, args.idempotencyKey);
  }
  withdrawals() { return this.req<import("@called/core").Withdrawal[]>("GET", "/v1/wallet/withdrawals"); }
  paperFaucet(amount: Micro) { return this.req<Me>("POST", "/v1/wallet/paper-faucet", { amount }); }

  // token & stats
  stats() { return this.req<import("@called/core").Stats>("GET", "/v1/stats"); }
  burns() { return this.req<import("@called/core").BurnRecord[]>("GET", "/v1/burns"); }
  stake(amount: number) { return this.req<Me>("POST", "/v1/token/stake", { amount }); }
  unstake(amount: number) { return this.req<Me>("POST", "/v1/token/unstake", { amount }); }

  // admin
  adminOverview() { return this.req<import("@called/core").AdminOverview>("GET", "/v1/admin/overview"); }
  adminSetMarket(id: string, patch: { status?: "OPEN" | "PAUSED"; curated?: boolean }) {
    return this.req<Market>("POST", `/v1/admin/markets/${encodeURIComponent(id)}`, patch);
  }
  adminWithdrawal(id: string, action: "approve" | "reject") {
    return this.req<import("@called/core").Withdrawal>("POST", `/v1/admin/withdrawals/${id}/${action}`, {});
  }
  async adminKillSwitch(on: boolean) { await this.req<void>("POST", "/v1/admin/killswitch", { on }); }
}

/** Live price stream from api/ — calls onPrices with { marketId: yesPrice }. Returns a disposer. */
export function subscribePrices(base: string, onPrices: (m: Record<string, number>) => void): () => void {
  if (typeof window === "undefined" || typeof WebSocket === "undefined") return () => {};
  const url = base.replace(/^http/, "ws").replace(/\/$/, "") + "/v1/ws";
  let ws: WebSocket | null = null;
  let closed = false;
  let retry = 1000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const connect = () => {
    if (closed) return;
    try { ws = new WebSocket(url); } catch { schedule(); return; }
    ws.onopen = () => { retry = 1000; ws?.send(JSON.stringify({ type: "subscribe", channel: "prices" })); };
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        // accepted shapes: {type:"prices", data:{id:p}} | {type:"price", marketId, yesPrice} | {id:p}
        // api shape: {type:"prices", markets:[{id, yesPrice, status}]}
        if (msg?.type === "prices" && Array.isArray(msg.markets)) {
          const out: Record<string, number> = {};
          for (const m of msg.markets) if (m?.id != null) out[m.id] = Number(m.yesPrice);
          onPrices(out);
        } else if (msg?.type === "price" && msg.marketId) onPrices({ [msg.marketId]: Number(msg.yesPrice ?? msg.price) });
        else if (msg?.data && typeof msg.data === "object") onPrices(normalize(msg.data));
        else if (msg?.mids && typeof msg.mids === "object") onPrices(normalize(msg.mids));
      } catch {}
    };
    ws.onclose = () => schedule();
    ws.onerror = () => ws?.close();
  };
  const schedule = () => {
    if (closed) return;
    timer = setTimeout(connect, retry);
    retry = Math.min(retry * 2, 30_000);
  };
  connect();
  return () => { closed = true; clearTimeout(timer); ws?.close(); };
}

function normalize(o: Record<string, unknown>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(o)) {
    const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : typeof v === "object" && v ? Number((v as { yesPrice?: unknown }).yesPrice) : NaN;
    if (Number.isFinite(n)) out[k] = n;
  }
  return out;
}
