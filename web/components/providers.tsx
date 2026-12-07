"use client";
import "@rainbow-me/rainbowkit/styles.css";
import { useState } from "react";
import { WagmiProvider } from "wagmi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RainbowKitProvider, darkTheme } from "@rainbow-me/rainbowkit";
import { wagmiConfig, elysium } from "@/lib/wagmi";
import { APP_NAME } from "@called/core";

const theme = darkTheme({ accentColor: "#D4FF3A", accentColorForeground: "#000000", borderRadius: "medium", overlayBlur: "small" });
theme.colors.modalBackground = "#0A0A0A";
theme.colors.modalBorder = "#1F1F1F";
theme.fonts.body = "var(--font-geist-sans), system-ui, sans-serif";

export function Providers({ children }: { children: React.ReactNode }) {
  const [qc] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 4_000, refetchOnWindowFocus: false, retry: 1 },
          mutations: { retry: false },
        },
      }),
  );
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={qc}>
        <RainbowKitProvider theme={theme} initialChain={elysium} appInfo={{ appName: APP_NAME }} modalSize="compact">
          {children}
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
