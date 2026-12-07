"use client";
import { LazyMotion, domAnimation } from "framer-motion";
import { EnterAppProvider } from "@/components/cinematic/EnterAppProvider";
import { CursorGlow } from "./CursorGlow";
import { SmoothScroll } from "./SmoothScroll";

export function MarketingShell({ appName, children }: { appName: string; children: React.ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <EnterAppProvider appName={appName}>
        <SmoothScroll />
        <CursorGlow />
        {children}
      </EnterAppProvider>
    </LazyMotion>
  );
}
