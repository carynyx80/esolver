"use client";
import type { ReactNode } from "react";
import { useAccount } from "wagmi";
import { ConnectButton, useConnectModal } from "@rainbow-me/rainbowkit";
import { useMe, useAuthActions } from "@/lib/client/hooks";
import { useSiweSignIn } from "@/lib/client/siwe";
import { IS_PAPER } from "@/lib/client";
import { useUi } from "@/lib/client/store";
import { shortAddr } from "@/lib/format";
import { Button, Modal, Skeleton } from "./ui";
import { I } from "./icons";

/** Top-bar auth control: connect → sign in (SIWE) → signed-in account chip. */
export function AuthButton() {
  const me = useMe();
  const setSignIn = useUi((s) => s.setSignIn);
  if (me.isLoading) return <Skeleton className="h-8 w-24" />;
  if (me.data) {
    return (
      <ConnectButton.Custom>
        {({ account, openAccountModal }) => (
          <button
            onClick={() => (account ? openAccountModal() : setSignIn(true))}
            className="flex h-8 items-center gap-2 rounded-sm border border-rule bg-card pl-1 pr-2.5 text-[13px] hover:border-ink"
            aria-label="Account"
          >
            <span className="num grid h-6 w-6 place-items-center rounded-sm bg-ink text-[10px] font-bold text-paper">{me.data!.displayName.slice(0, 2).toUpperCase()}</span>
            <span className="hidden max-w-[110px] truncate font-medium sm:inline">{me.data!.displayName || shortAddr(me.data!.address)}</span>
          </button>
        )}
      </ConnectButton.Custom>
    );
  }
  return (
    <Button size="sm" onClick={() => setSignIn(true)}>Sign in</Button>
  );
}

export function SignInModal() {
  const open = useUi((s) => s.signIn);
  const setOpen = useUi((s) => s.setSignIn);
  return (
    <Modal open={open} onClose={() => setOpen(false)} title="Get on the floor">
      <SignInPanel onDone={() => setOpen(false)} />
    </Modal>
  );
}

export function SignInPanel({ onDone }: { onDone?: () => void }) {
  const { isConnected, address } = useAccount();
  const { openConnectModal } = useConnectModal();
  const siwe = useSiweSignIn();
  const { guest } = useAuthActions();
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-2">
        Connect an EVM wallet on Elysium and sign one message to prove it&apos;s you. No gas, no transaction.
      </p>
      {!isConnected ? (
        <Button className="w-full" size="lg" onClick={() => openConnectModal?.()}>
          <I.wallet /> Connect wallet
        </Button>
      ) : (
        <Button className="w-full" size="lg" loading={siwe.isPending} onClick={() => siwe.mutate(undefined, { onSuccess: () => onDone?.() })}>
          Sign in as <span className="num">{shortAddr(address)}</span>
        </Button>
      )}
      {IS_PAPER && (
        <>
          <div className="caps flex items-center gap-3 py-1 text-mute">
            <span className="h-px flex-1 bg-rule" />or<span className="h-px flex-1 bg-rule" />
          </div>
          <Button variant="outline" className="w-full" size="lg" loading={guest.isPending} onClick={() => guest.mutate(undefined, { onSuccess: () => onDone?.() })}>
            Continue as guest
          </Button>
          <p className="text-center text-xs text-mute">Paper mode: play money, real markets. Nothing leaves your browser.</p>
        </>
      )}
    </div>
  );
}

/** Wrap pages that need a session. */
export function AuthGate({ children, title = "Sign in to continue", body }: { children: ReactNode; title?: string; body?: string }) {
  const me = useMe();
  if (me.isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-16" />
        <Skeleton className="h-10" />
        <Skeleton className="h-48" />
      </div>
    );
  }
  if (!me.data) {
    return (
      <div className="mx-auto max-w-md py-6">
        <p className="caps text-mute">Members only</p>
        <h1 className="mt-2 border-b border-rule-strong pb-3 font-serif text-5xl leading-[0.9] tracking-display">{title}</h1>
        <p className="mt-3 text-sm text-ink-2">{body ?? "Your bets, balance and history live behind sign-in."}</p>
        <div className="mt-6 border border-rule-strong bg-card p-5">
          <SignInPanel />
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

export function useRequireAuth() {
  const me = useMe();
  const setSignIn = useUi((s) => s.setSignIn);
  return (fn: () => void) => {
    if (!me.data) { setSignIn(true); return; }
    fn();
  };
}
