/** viem clients for Elysium (chainId 99901). Private keys are only read here and never logged. */
import { createPublicClient, createWalletClient, defineChain, http, parseAbi, type Address, type PublicClient, type WalletClient, type Chain } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { ELYSIUM } from "@called/core";
import type { Env } from "../env";

export const ERC20_ABI = parseAbi([
  "event Transfer(address indexed from, address indexed to, uint256 value)",
  "function balanceOf(address) view returns (uint256)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function decimals() view returns (uint8)",
]);

export const TRANSFER_EVENT = ERC20_ABI[0];

export function elysiumChain(env: Env): Chain {
  return defineChain({
    id: env.CHAIN_ID,
    name: ELYSIUM.name,
    nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
    rpcUrls: { default: { http: [env.ELYSIUM_RPC_URL] } },
    blockExplorers: { default: { name: "Elysium Explorer", url: ELYSIUM.explorerUrl } },
  });
}

export function publicClient(env: Env): PublicClient {
  return createPublicClient({ chain: elysiumChain(env), transport: http(env.ELYSIUM_RPC_URL, { timeout: 15_000, retryCount: 2 }) }) as PublicClient;
}

/** Company hot wallet signer — worker only. Returns null when no key configured. */
export function companyWallet(env: Env): WalletClient | null {
  if (!env.COMPANY_WALLET_PRIVATE_KEY) return null;
  const account = privateKeyToAccount(env.COMPANY_WALLET_PRIVATE_KEY as `0x${string}`);
  if (env.COMPANY_WALLET_ADDRESS && account.address.toLowerCase() !== env.COMPANY_WALLET_ADDRESS.toLowerCase()) {
    throw new Error("COMPANY_WALLET_PRIVATE_KEY does not match COMPANY_WALLET_ADDRESS");
  }
  return createWalletClient({ account, chain: elysiumChain(env), transport: http(env.ELYSIUM_RPC_URL, { timeout: 30_000 }) });
}

export async function usdcBalanceOf(env: Env, client: PublicClient, address: string): Promise<bigint> {
  return client.readContract({ address: env.USDC_ADDRESS as Address, abi: ERC20_ABI, functionName: "balanceOf", args: [address as Address] });
}
