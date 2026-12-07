import { describe, expect, it } from "vitest";
import { matchDepositPure } from "../src/services/deposits";

const users = [
  { id: "a", address: "0xAaAaAaAaAaAaAaAaAaAaAaAaAaAaAaAaAaAaAaAa", depositNonce: 123 },
  { id: "b", address: "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", depositNonce: 1456 },
  { id: "c", address: "0xcccccccccccccccccccccccccccccccccccccccc", depositNonce: 2456 },
];

describe("matchDepositPure", () => {
  it("matches by sender address (case-insensitive) first", () => {
    expect(matchDepositPure("0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", 10_000_456n, users)).toEqual({ userId: "a", by: "address" });
  });
  it("matches by amount nonce when exactly one user owns the bucket", () => {
    expect(matchDepositPure("0x1111111111111111111111111111111111111111", 50_000_123n, users)).toEqual({ userId: "a", by: "nonce" });
  });
  it("ambiguous bucket → unmatched", () => {
    expect(matchDepositPure("0x1111111111111111111111111111111111111111", 50_000_456n, users)).toBeNull();
  });
  it("bucket 0 never matches", () => {
    expect(matchDepositPure("0x1111111111111111111111111111111111111111", 50_000_000n, users)).toBeNull();
  });
  it("unknown bucket → unmatched", () => {
    expect(matchDepositPure("0x1111111111111111111111111111111111111111", 50_000_999n, users)).toBeNull();
  });
});
