"use client";
import type { ReactNode } from "react";
import { useAccount } from "wagmi";
import { ConnectButton, useConnectModal } from "@rainbow-me/rainbowkit";
import { useMe, useAuthActions } from "@/lib/client/hooks";
import { useSiweSignIn } from "@/lib/client/siwe";
import { IS_PAPER } from "@/lib/client";
import { useUi } from "@/lib/client/store";
import { shortAddr } from "@/lib/format";
import { Button, Modal, Skeleton, Empty } from "./ui";
import { I } from "./icons";

/** Top-bar auth control: connect → sign in (SIWE) → signed-in pill. */
export function AuthButton() {
  const me = useMe();
  const setSignIn = useUi((s) => s.setSignIn);
  if (me.isLoading) return <Skeleton className="h-9 w-28 rounded-full" />;
  if (me.data) {
    return (
      <ConnectButton.Custom>
        {({ account, openAccountModal }) => (
          <button
            onClick={() => (account ? openAccountModal() : setSignIn(true))}
            className="flex h-9 items-center gap-2 rounded-full border border-line bg-night pl-1 pr-3 text-sm hover:border-white/40"
            aria-label="Account"
          >
            <span className="grid h-7 w-7 place-items-center rounded-full bg-lime text-[11px] font-bold text-black">{me.data!.displayName.slice(0, 2).toUpperCase()}</span>
            <span className="hidden max-w-[120px] truncate sm:inline">{me.data!.displayName || shortAddr(me.data!.address)}</span>
          </button>
        )}
      </ConnectButton.Custom>
    );
  }
  return (
    <Button size="sm" className="h-9 px-4" onClick={() => setSignIn(true)}>
      Sign in
    </Button>
  );
}

export function SignInModal() {
  const open = useUi((s) => s.signIn);
  const setOpen = useUi((s) => s.setSignIn);
  return (
    <Modal open={open} onClose={() => setOpen(false)} title="Get in">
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
      <p className="text-sm text-mute">
        Connect an EVM wallet on Elysium and sign a message to prove it&apos;s you. No gas, no transaction.
      </p>
      {!isConnected ? (
        <Button className="w-full" size="lg" onClick={() => openConnectModal?.()}>
          <I.wallet /> Connect wallet
        </Button>
      ) : (
        <Button className="w-full" size="lg" loading={siwe.isPending} onClick={() => siwe.mutate(undefined, { onSuccess: () => onDone?.() })}>
          Sign in as {shortAddr(address)}
        </Button>
      )}
      {IS_PAPER && (
        <>
          <div className="flex items-center gap-3 py-1 text-[11px] uppercase tracking-widest text-mute">
            <span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" />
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
        <Skeleton className="h-24" />
        <Skeleton className="h-48" />
      </div>
    );
  }
  if (!me.data) {
    return (
      <div className="mx-auto max-w-md py-8">
        <Empty icon={<I.wallet width={28} height={28} />} title={title} body={body ?? "Your bets, balance and history live behind sign-in."} />
        <div className="mt-6 rounded-2xl border border-line bg-night p-5">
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
