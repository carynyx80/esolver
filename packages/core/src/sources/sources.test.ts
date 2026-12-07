import { describe, expect, it } from "vitest";
import { HyperliquidSource, parseDescription, parseHlTime, parseOutcomeMeta, type HlOutcomeMeta } from "./hyperliquid";
import { PaperSource, SAMPLE_MARKETS } from "./paper";
import { HybridSource } from "./hybrid";
import { CATEGORIES } from "../config";

const NOW = Date.UTC(2026, 11, 7, 12, 0);
const yn = [{ name: "Yes" }, { name: "No" }];
const META: HlOutcomeMeta = {
  outcomes: [
    { outcome: 62050, name: "Recurring", description: "class:priceBinary|underlying:ETH|expiry:20261208-0600|targetPrice:1484.8|period:1d", sideSpecs: yn },
    { outcome: 62040, name: "Recurring", description: "class:priceBinary|underlying:BTC|expiry:20261206-0600|targetPrice:50000|period:1d", sideSpecs: yn }, // expired
    { outcome: 62980, name: "template:binaryPrice", description: "perp:BTC|priceDescription:BTC-USDC perp mark|seconds:60|threshold:47618|time:20261207-2145", sideSpecs: yn },
    { outcome: 58942, name: "template:binaryPrice", description: "perp:xyz:XYZ100|priceDescription:x|seconds:90|threshold:26705|time:20261211-2100", sideSpecs: yn },
    { outcome: 53892, name: "template:priceTouch", description: "perp:HYPE|priceDescription:HYPE-USDC perp mark|seconds:3|target:80|time:20270101-0000", sideSpecs: yn },
    { outcome: 62258, name: "template:scalarPrice", description: "high:50000|low:49000|perp:BTC|seconds:90|time:20261208-0800", sideSpecs: yn },
    { outcome: 62166, name: "template:sportsContestWinner", description: "competition:CS2 Major|participantA:FUT|participantB:Natus Vincere|scheduledStart:20261210-1200|resolutionDeadline:20270310-1200", sideSpecs: yn },
    { outcome: 60056, name: "template fallback", description: "other", sideSpecs: yn },
    { outcome: 60057, name: "template:sportsContestParticipant2", description: "participant:Villarreal CF", sideSpecs: yn },
    { outcome: 60058, name: "template:sportsContestDraw2", description: "", sideSpecs: yn },
    { outcome: 60059, name: "template:sportsContestParticipant2", description: "participant:Sabah Baku", sideSpecs: yn },
    { outcome: 19987, name: "template fallback", description: "other", sideSpecs: yn },
    { outcome: 19988, name: "template:policyRateNoChange", description: "", sideSpecs: yn },
    { outcome: 19989, name: "template:policyRateDecrease", description: "", sideSpecs: yn },
    { outcome: 1488, name: "template:sportsTournamentParticipant", description: "participant:Buffalo Bills", sideSpecs: yn },
    { outcome: 62054, name: "Recurring Named Outcome", description: "index:0", sideSpecs: yn },
    { outcome: 62055, name: "Recurring Named Outcome", description: "index:1", sideSpecs: yn },
    { outcome: 62056, name: "Recurring Named Outcome", description: "index:2", sideSpecs: yn },
  ],
  questions: [
    { question: 785, name: "template:sportsContestResult", description: "competition:UEFA Champions League|participantA:Villarreal CF|participantB:Sabah Baku|resolutionDeadline:20270308-1745|scheduledStart:20261208-1745", fallbackOutcome: 60056, namedOutcomes: [60057, 60058, 60059], settledNamedOutcomes: [] },
    { question: 545, name: "template:policyRateDecision", description: "decisionLabel:December 2026|institution:Federal Open Market Committee|scheduledDecision:20261209-1900", fallbackOutcome: 19987, namedOutcomes: [19988, 19989], settledNamedOutcomes: [] },
    { question: 200, name: "template:sportsTournamentWinner", description: "competition:NFL|resolutionDeadline:20270221-1200|season:2027", fallbackOutcome: 1486, namedOutcomes: [1488] },
    { question: 796, name: "Recurring", description: "class:priceBucket|underlying:BTC|expiry:20261208-0600|priceThresholds:46853,48766|period:1d", fallbackOutcome: 62053, namedOutcomes: [62054, 62055, 62056] },
  ],
};
const MIDS = { "#620500": "0.170885", "#629800": "0.57", "#600570": "0.66", "#195": "1", "#199890": "0.01" };

describe("parseOutcomeMeta", () => {
  const ms = parseOutcomeMeta(META, MIDS, NOW);
  const q = (id: number) => ms.find((m) => m.id === `hl:${id}`);
  it("helpers", () => {
    expect(parseDescription("a:b|c:d:e")).toEqual({ a: "b", c: "d:e" });
    expect(parseHlTime("20261208-0600")).toBe(Date.UTC(2026, 11, 8, 6, 0));
    expect(parseHlTime("garbage")).toBeNull();
  });
  it("builds readable questions", () => {
    expect(q(62050)!.question).toBe("ETH above $1,484.80 by Dec 8, 06:00 UTC?");
    expect(q(62050)!.yesPrice).toBeCloseTo(0.170885);
    expect(q(62050)!.closesAt).toBe("2026-12-08T06:00:00.000Z");
    expect(q(62050)!.category).toBe("Crypto");
    expect(q(62050)!.sourceId).toBe("62050");
    expect(q(62980)!.question).toBe("BTC above $47,618 at Dec 7, 21:45 UTC?");
    expect(q(58942)!.category).toBe("Macro");
    expect(q(53892)!.question).toBe("Will HYPE hit $80.00 by Jan 1, 2027, 00:00 UTC?");
    expect(q(62166)!.question).toBe("Will FUT beat Natus Vincere — CS2 Major?");
    expect(q(60057)!.question).toBe("Will Villarreal CF beat Sabah Baku — UEFA Champions League?");
    expect(q(60057)!.category).toBe("Sports");
    expect(q(60058)!.question).toMatch(/draw/);
    expect(q(19988)!.question).toBe("Will the Fed hold rates in December 2026?");
    expect(q(19989)!.question).toBe("Will the Fed cut rates in December 2026?");
    expect(q(19989)!.category).toBe("Macro");
    expect(q(1488)!.question).toBe("Will Buffalo Bills win — NFL 2027?");
    expect(q(62054)!.question).toBe("BTC below $46,853 at Dec 8, 06:00 UTC?");
    expect(q(62055)!.question).toBe("BTC between $46,853 and $48,766 at Dec 8, 06:00 UTC?");
    expect(q(62056)!.question).toBe("BTC above $48,766 at Dec 8, 06:00 UTC?");
  });
  it("skips expired, scalar, fallback; defaults missing mid to 0.5", () => {
    expect(q(62040)).toBeUndefined();
    expect(q(62258)).toBeUndefined();
    expect(q(60056)).toBeUndefined();
    expect(q(60059)!.yesPrice).toBe(0.5);
    for (let i = 1; i < ms.length; i++) expect(Date.parse(ms[i]!.closesAt)).toBeGreaterThanOrEqual(Date.parse(ms[i - 1]!.closesAt));
  });
  it("HyperliquidSource uses fetchImpl + resolution mapping", async () => {
    const calls: any[] = [];
    const fetchImpl = async (_url: string, init?: any) => {
      const body = JSON.parse(init.body); calls.push(body);
      const data = body.type === "outcomeMeta" ? META : body.type === "allMids" ? MIDS
        : body.type === "settledOutcome" ? (body.outcome === 1 ? { settleFraction: "1.0" } : body.outcome === 2 ? { settleFraction: "0.0" } : body.outcome === 3 ? { settleFraction: "0.5" } : null)
        : { levels: [[{ px: "0.4", sz: "10" }], [{ px: "0.42", sz: "5" }]] };
      return { ok: true, status: 200, json: async () => data };
    };
    const src = new HyperliquidSource({ fetchImpl, maxMarkets: 3 });
    const now = Date.now; Date.now = () => NOW;
    try { expect((await src.listMarkets()).length).toBe(3); } finally { Date.now = now; }
    expect(await src.getResolution("1")).toBe("YES");
    expect(await src.getResolution("2")).toBe("NO");
    expect(await src.getResolution("3")).toBe("VOID");
    expect(await src.getResolution("4")).toBeNull();
    const ob = await src.getOrderBook("62050");
    expect(ob.mid).toBeCloseTo(0.41);
    expect(calls.at(-1)).toEqual({ type: "l2Book", coin: "#620500" });
    expect(await src.getMids(["62050"])).toEqual({ "62050": 0.170885 });
    await expect(src.placeHedge()).rejects.toThrow(/read-only/);
  });
});

describe("PaperSource", () => {
  it("covers all categories, spreads closes, deterministic", async () => {
    let t = NOW;
    const a = new PaperSource({ now: () => t });
    const b = new PaperSource({ now: () => t });
    const ms = await a.listMarkets();
    expect(ms.length).toBe(SAMPLE_MARKETS.length);
    expect(new Set(ms.map((m) => m.category))).toEqual(new Set(CATEGORIES));
    expect(await b.listMarkets()).toEqual(ms);
    const ins = ms.map((m) => Date.parse(m.closesAt) - t);
    expect(Math.min(...ins)).toBeLessThan(30 * 60_000);
    expect(Math.max(...ins)).toBeGreaterThan(3 * 86_400_000);
    expect(Math.max(...ins)).toBeLessThanOrEqual(30 * 86_400_000);
    for (const m of ms) { expect(m.yesPrice).toBeGreaterThan(0); expect(m.yesPrice).toBeLessThan(1); expect(m.question).not.toContain("{date}"); }
    // prices move over time
    const first = ms[0]!;
    expect(await a.getResolution(first.sourceId)).toBeNull();
    const p1 = (await a.getMids([first.sourceId]))[first.sourceId];
    t += Math.floor((Date.parse(first.closesAt) - t) / 2);
    const p2 = (await a.getMids([first.sourceId]))[first.sourceId];
    expect(p1).not.toBe(p2);
    // resolves after close
    t = Date.parse(first.closesAt) + 31_000;
    const r = await a.getResolution(first.sourceId);
    expect(["YES", "NO", "VOID"]).toContain(r);
    expect(r).toBe(a.outcomeOf(first.sourceId));
    // next instance appears
    expect((await a.listMarkets()).find((m) => m.id === first.id)).toBeUndefined();
    const fill = await a.placeHedge({ sourceId: first.sourceId, side: "YES", size: 10, limitPrice: 0.5, clientOrderId: "c" });
    expect(fill).toMatchObject({ filledSize: 10, avgPrice: 0.5 });
  });

  it("HybridSource falls back to paper", async () => {
    const bad = new HyperliquidSource({ fetchImpl: async () => { throw new Error("down"); } });
    const h = new HybridSource({ primary: bad, fallback: new PaperSource({ now: () => NOW }) });
    const ms = await h.listMarkets();
    expect(ms.length).toBeGreaterThan(0);
    expect(h.name).toBe("paper");
    expect(ms[0]!.source).toBe("paper");
  });
});
