import type { Metadata } from "next";
import { APP_NAME } from "@called/core";
import { Providers } from "@/components/providers";
import { AppShell } from "@/components/app/shell";

export const metadata: Metadata = { title: `${APP_NAME} — App` };

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Providers>
      <AppShell>{children}</AppShell>
    </Providers>
  );
}
