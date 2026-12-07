import { EnterAppProvider } from "@/components/cinematic/EnterAppProvider";

/** Marketing chrome: only the Enter App cinematic provider. No smooth-scroll, cursor or motion libraries. */
export function MarketingShell({ appName, children }: { appName: string; children: React.ReactNode }) {
  return <EnterAppProvider appName={appName}>{children}</EnterAppProvider>;
}
