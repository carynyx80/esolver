"use client";
import "@rainbow-me/rainbowkit/styles.css";
import { useState } from "react";
import { WagmiProvider } from "wagmi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RainbowKitProvider, lightTheme } from "@rainbow-me/rainbowkit";
import { wagmiConfig, elysium } from "@/lib/wagmi";
import { APP_NAME } from "@called/core";

/** RainbowKit restyled to the "Trading Floor" system: paper, ink accent, small radius, hairline rules. */
const theme = lightTheme({ accentColor: "#121212", accentColorForeground: "#F4F1E9", borderRadius: "small", overlayBlur: "none", fontStack: "system" });
theme.colors.modalBackground = "#FBFAF6";
theme.colors.modalBorder = "#121212";
theme.colors.modalText = "#121212";
theme.colors.modalTextSecondary = "#6F6A5F";
theme.colors.modalTextDim = "#6F6A5F";
theme.colors.modalBackdrop = "rgba(18,18,18,0.4)";
theme.colors.actionButtonBorder = "#D8D2C3";
theme.colors.actionButtonSecondaryBackground = "#EBE7DC";
theme.colors.generalBorder = "#D8D2C3";
theme.colors.generalBorderDim = "#E1DCCD";
theme.colors.menuItemBackground = "#EBE7DC";
theme.colors.profileForeground = "#F4F1E9";
theme.colors.selectedOptionBorder = "#FF4D00";
theme.colors.connectButtonBackground = "#FBFAF6";
theme.colors.connectButtonText = "#121212";
theme.colors.closeButton = "#3B3934";
theme.colors.closeButtonBackground = "#EBE7DC";
theme.colors.error = "#B83700";
theme.shadows.dialog = "4px 4px 0 0 #121212";
theme.shadows.connectButton = "none";
theme.shadows.profileDetailsAction = "none";
theme.shadows.selectedOption = "none";
theme.shadows.selectedWallet = "none";
theme.shadows.walletLogo = "none";
theme.fonts.body = "var(--font-geist-sans), system-ui, sans-serif";
theme.radii.modal = "4px";
theme.radii.modalMobile = "4px";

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
