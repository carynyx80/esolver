/** Client-safe live reads for the marketing page (no wagmi/viem — raw JSON-RPC). */

/** USDC balanceOf(wallet) via raw eth_call, in micro-USDC (USDC has 6 decimals). Core constants are passed in as props to keep the core barrel out of client bundles. */
export async function readUsdcBalance(wallet: string, rpc: string, usdc: string): Promise<number> {
  const addr = wallet.toLowerCase().replace(/^0x/, "");
  if (!/^[0-9a-f]{40}$/.test(addr)) throw new Error("bad address");
  const data = "0x70a08231" + addr.padStart(64, "0");
  const res = await fetch(rpc, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: usdc, data }, "latest"] }),
  });
  const j = (await res.json()) as { result?: string; error?: { message: string } };
  if (!j.result) throw new Error(j.error?.message ?? "rpc error");
  const raw = BigInt(j.result === "0x" ? "0x0" : j.result);
  // USDC has 6 decimals == micro units
  return Number(raw);
}
