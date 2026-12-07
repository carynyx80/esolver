import { describe, expect, it } from "vitest";
import { S, parse } from "../src/schemas";

const key = "idem-12345678";
describe("route validation", () => {
  it("accepts a valid bet", () => {
    expect(parse(S.placeBet, { marketId: "paper:x-1", side: "YES", stake: 5_000_000, idempotencyKey: key }).stake).toBe(5_000_000);
  });
  it("rejects fractional micro, bad side, short key", () => {
    for (const b of [
      { marketId: "m", side: "YES", stake: 1.5, idempotencyKey: key },
      { marketId: "m", side: "MAYBE", stake: 1, idempotencyKey: key },
      { marketId: "m", side: "NO", stake: 1, idempotencyKey: "x" },
      { marketId: "m", side: "NO", stake: 1, idempotencyKey: key, maxPrice: 1.2 },
    ]) expect(() => parse(S.placeBet, b)).toThrowError(/VALIDATION|must|Invalid|Expected|less|greater/);
  });
  it("throws CalledError VALIDATION with status 400", () => {
    try { parse(S.quote, {}); } catch (e) { expect((e as { code: string; status: number }).code).toBe("VALIDATION"); expect((e as { status: number }).status).toBe(400); }
  });
  it("parlay legs: 2..5, distinct markets", () => {
    expect(() => parse(S.placeParlay, { legs: [{ marketId: "a", side: "YES" }], stake: 1, idempotencyKey: key })).toThrow();
    expect(() => parse(S.placeParlay, { legs: [{ marketId: "a", side: "YES" }, { marketId: "a", side: "NO" }], stake: 1, idempotencyKey: key })).toThrow();
    expect(parse(S.placeParlay, { legs: [{ marketId: "a", side: "YES" }, { marketId: "b", side: "NO" }], stake: 1, idempotencyKey: key }).legs).toHaveLength(2);
  });
  it("withdraw requires 0x address", () => {
    expect(() => parse(S.withdraw, { toAddress: "nope", amount: 5_000_000, idempotencyKey: key })).toThrow();
  });
  it("admin market patch needs a field", () => {
    expect(() => parse(S.adminMarket, {})).toThrow();
    expect(parse(S.adminMarket, { status: "PAUSED" }).status).toBe("PAUSED");
  });
});
