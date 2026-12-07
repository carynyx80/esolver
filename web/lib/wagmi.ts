"use client";
import { createConfig, http } from "wagmi";
import { defineChain, erc20Abi } from "viem";
import { connectorsForWallets } from "@rainbow-me/rainbowkit";
import {
  injectedWallet,
  metaMaskWallet,
  coinbaseWallet,
  walletConnectWallet,
  rainbowWallet,
  rabbyWallet,
} from "@rainbow-me/rainbowkit/wallets";
import { APP_NAME, ELYSIUM } from "@called/core";

const rpcUrl = process.env.NEXT_PUBLIC_ELYSIUM_RPC || ELYSIUM.rpcUrl;

export const elysium = defineChain({
  id: ELYSIUM.chainId,
  name: ELYSIUM.name,
  nativeCurrency: { name: "HYPE", symbol: ELYSIUM.nativeSymbol, decimals: 18 },
  rpcUrls: { default: { http: [rpcUrl] } },
  blockExplorers: { default: { name: "Elysium Explorer", url: ELYSIUM.explorerUrl } },
});

export const USDC_ADDRESS = ELYSIUM.usdc as `0x${string}`;
export { erc20Abi };

const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID;
export const hasWalletConnect = !!projectId;

/**
 * Without a WalletConnect projectId we only offer wallets that never touch WalletConnect
 * (browser-injected + Coinbase). The placeholder id is never used by those connectors.
 */
const connectors = connectorsForWallets(
  projectId
    ? [
        { groupName: "Popular", wallets: [metaMaskWallet, rabbyWallet, coinbaseWallet, rainbowWallet, walletConnectWallet] },
        { groupName: "Other", wallets: [injectedWallet] },
      ]
    : [{ groupName: "Browser", wallets: [injectedWallet, rabbyWallet, coinbaseWallet] }],
  {
    appName: APP_NAME,
    projectId: projectId || "00000000000000000000000000000000",
  },
);

export const wagmiConfig = createConfig({
  chains: [elysium],
  connectors,
  transports: { [elysium.id]: http(rpcUrl) },
  ssr: true,
});
