/**
 * USDC → token swap on a Uniswap v4 pool via the UniversalRouter (Elysium deployment from docs/RESEARCH.md),
 * then transfer of the bought tokens to DEAD_ADDRESS. Used by the burn worker in live mode only.
 *
 * Encoding: commands = [V4_SWAP (0x10)], input = abi.encode(bytes actions, bytes[] params) with
 * actions = SWAP_EXACT_IN_SINGLE (0x06) | SETTLE_ALL (0x0c) | TAKE_ALL (0x0f).
 * Token approvals go through Permit2 (USDC.approve(Permit2) + Permit2.approve(USDC, router)).
 * NOTE: not exercised against a live pool (needs a funded key + configured BURN_POOL_KEY).
 */
import { DEAD_ADDRESS } from "@called/core";
import { encodeAbiParameters, encodePacked, parseAbi, parseAbiParameters, type Address, type Hex, type PublicClient, type WalletClient } from "viem";
import { ERC20_ABI } from "../lib/chain";

export interface PoolKey { currency0: Address; currency1: Address; fee: number; tickSpacing: number; hooks: Address }

const ROUTER_ABI = parseAbi(["function execute(bytes commands, bytes[] inputs, uint256 deadline) payable"]);
const PERMIT2_ABI = parseAbi([
  "function approve(address token, address spender, uint160 amount, uint48 expiration)",
  "function allowance(address user, address token, address spender) view returns (uint160 amount, uint48 expiration, uint48 nonce)",
]);
const QUOTER_ABI = [
  {
    type: "function",
    name: "quoteExactInputSingle",
    stateMutability: "nonpayable",
    inputs: [
      {
        name: "params",
        type: "tuple",
        components: [
          { name: "poolKey", type: "tuple", components: [
            { name: "currency0", type: "address" }, { name: "currency1", type: "address" }, { name: "fee", type: "uint24" },
            { name: "tickSpacing", type: "int24" }, { name: "hooks", type: "address" },
          ] },
          { name: "zeroForOne", type: "bool" },
          { name: "exactAmount", type: "uint128" },
          { name: "hookData", type: "bytes" },
        ],
      },
    ],
    outputs: [{ name: "amountOut", type: "uint256" }, { name: "gasEstimate", type: "uint256" }],
  },
] as const;

const V4_SWAP = 0x10;
const SWAP_EXACT_IN_SINGLE = 0x06;
const SETTLE_ALL = 0x0c;
const TAKE_ALL = 0x0f;

export function parsePoolKey(json: string): PoolKey {
  const k = JSON.parse(json) as PoolKey;
  for (const f of ["currency0", "currency1", "hooks"] as const) if (!/^0x[0-9a-fA-F]{40}$/.test(String(k[f]))) throw new Error(`BURN_POOL_KEY.${f} invalid`);
  if (!Number.isInteger(k.fee) || !Number.isInteger(k.tickSpacing)) throw new Error("BURN_POOL_KEY fee/tickSpacing invalid");
  return k;
}

/** Pure: build UniversalRouter.execute calldata args for an exact-in single-pool v4 swap. */
export function buildV4SwapInputs(key: PoolKey, zeroForOne: boolean, amountIn: bigint, minOut: bigint): { commands: Hex; inputs: Hex[] } {
  const actions = encodePacked(["uint8", "uint8", "uint8"], [SWAP_EXACT_IN_SINGLE, SETTLE_ALL, TAKE_ALL]);
  const swapParams = encodeAbiParameters(
    parseAbiParameters("((address currency0,address currency1,uint24 fee,int24 tickSpacing,address hooks) poolKey,bool zeroForOne,uint128 amountIn,uint128 amountOutMinimum,bytes hookData)"),
    [{ poolKey: key, zeroForOne, amountIn, amountOutMinimum: minOut, hookData: "0x" }],
  );
  const currencyIn = zeroForOne ? key.currency0 : key.currency1;
  const currencyOut = zeroForOne ? key.currency1 : key.currency0;
  const settle = encodeAbiParameters(parseAbiParameters("address,uint256"), [currencyIn, amountIn]);
  const take = encodeAbiParameters(parseAbiParameters("address,uint256"), [currencyOut, minOut]);
  const input = encodeAbiParameters(parseAbiParameters("bytes,bytes[]"), [actions, [swapParams, settle, take]]);
  return { commands: encodePacked(["uint8"], [V4_SWAP]), inputs: [input] };
}

export interface SwapAndBurnArgs {
  pub: PublicClient;
  wallet: WalletClient;
  router: Address;
  quoter: Address;
  permit2: Address;
  usdc: Address;
  token: Address;
  key: PoolKey;
  amountIn: bigint;
  maxSlippageBps: number;
}

export async function swapUsdcAndBurn(a: SwapAndBurnArgs): Promise<{ swapTxHash: Hex; burnTxHash: Hex; tokenAmount: bigint }> {
  const account = a.wallet.account!;
  const owner = account.address;
  const lc = (x: string) => x.toLowerCase();
  if (![lc(a.key.currency0), lc(a.key.currency1)].includes(lc(a.usdc)) || ![lc(a.key.currency0), lc(a.key.currency1)].includes(lc(a.token))) {
    throw new Error("BURN_POOL_KEY must be the USDC/token pool");
  }
  const zeroForOne = lc(a.key.currency0) === lc(a.usdc);

  // 1) approvals: USDC → Permit2 (once), Permit2 → router (per amount)
  const erc20Allowance = await a.pub.readContract({ address: a.usdc, abi: ERC20_ABI, functionName: "allowance", args: [owner, a.permit2] });
  if (erc20Allowance < a.amountIn) {
    const h = await a.wallet.writeContract({ address: a.usdc, abi: ERC20_ABI, functionName: "approve", args: [a.permit2, 2n ** 256n - 1n], account, chain: a.wallet.chain });
    await a.pub.waitForTransactionReceipt({ hash: h });
  }
  const [p2amt, p2exp] = await a.pub.readContract({ address: a.permit2, abi: PERMIT2_ABI, functionName: "allowance", args: [owner, a.usdc, a.router] });
  const nowS = Math.floor(Date.now() / 1000);
  if (p2amt < a.amountIn || Number(p2exp) < nowS + 600) {
    const h = await a.wallet.writeContract({ address: a.permit2, abi: PERMIT2_ABI, functionName: "approve", args: [a.usdc, a.router, 2n ** 160n - 1n, nowS + 30 * 86400], account, chain: a.wallet.chain });
    await a.pub.waitForTransactionReceipt({ hash: h });
  }

  // 2) quote → min out
  const { result } = await a.pub.simulateContract({
    address: a.quoter,
    abi: QUOTER_ABI,
    functionName: "quoteExactInputSingle",
    args: [{ poolKey: a.key, zeroForOne, exactAmount: a.amountIn, hookData: "0x" }],
    account: owner,
  });
  const quoted = result[0];
  const minOut = (quoted * BigInt(10_000 - a.maxSlippageBps)) / 10_000n;

  // 3) swap
  const before = await a.pub.readContract({ address: a.token, abi: ERC20_ABI, functionName: "balanceOf", args: [owner] });
  const { commands, inputs } = buildV4SwapInputs(a.key, zeroForOne, a.amountIn, minOut);
  const swapTxHash = await a.wallet.writeContract({ address: a.router, abi: ROUTER_ABI, functionName: "execute", args: [commands, inputs, BigInt(nowS + 600)], account, chain: a.wallet.chain });
  const sr = await a.pub.waitForTransactionReceipt({ hash: swapTxHash });
  if (sr.status !== "success") throw new Error(`swap reverted ${swapTxHash}`);
  const after = await a.pub.readContract({ address: a.token, abi: ERC20_ABI, functionName: "balanceOf", args: [owner] });
  const bought = after - before;
  if (bought <= 0n) throw new Error("swap returned no tokens");

  // 4) burn = transfer to dead address
  const burnTxHash = await a.wallet.writeContract({ address: a.token, abi: ERC20_ABI, functionName: "transfer", args: [DEAD_ADDRESS as Address, bought], account, chain: a.wallet.chain });
  const br = await a.pub.waitForTransactionReceipt({ hash: burnTxHash });
  if (br.status !== "success") throw new Error(`burn transfer reverted ${burnTxHash}`);
  return { swapTxHash, burnTxHash, tokenAmount: bought };
}
