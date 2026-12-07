"use client";
import { useEffect, useState } from "react";
import { useDisconnect } from "wagmi";
import { useRouter } from "next/navigation";
import { useAuthActions, useMe } from "@/lib/client/hooks";
import { IS_PAPER, resetPaperData } from "@/lib/client";
import { readMuted, writeMuted, useSettings, toast } from "@/lib/client/store";
import { shortAddr } from "@/lib/format";
import { Button, Card, PageHeader, Toggle, Modal, cx } from "@/components/app/ui";
import { PRESETS } from "@/components/app/bet-panel";

function Row({ title, body, children }: { title: string; body?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line py-4 last:border-0">
      <div className="min-w-0">
        <p className="font-medium">{title}</p>
        {body && <p className="text-sm text-mute">{body}</p>}
      </div>
      {children}
    </div>
  );
}

export default function SettingsPage() {
  const s = useSettings();
  const me = useMe();
  const { logout } = useAuthActions();
  const { disconnect } = useDisconnect();
  const router = useRouter();
  const [muted, setMuted] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  useEffect(() => setMuted(readMuted()), []);

  return (
    <>
      <PageHeader title="Settings" />
      <Card className="px-5">
        <Row title="Mute sounds" body="Silences the Enter App cinematic and in-app sounds. Shared with the homepage.">
          <Toggle checked={muted} onChange={(b) => { setMuted(b); writeMuted(b); }} label="Mute sounds" />
        </Row>
        <Row title="Anonymous by default" body="New bets hide your wallet and size from the public feed and leaderboard.">
          <Toggle checked={s.defaultPrivate} onChange={s.setDefaultPrivate} label="Anonymous by default" />
        </Row>
        <Row title="Default stake" body="Pre-selected amount on tickets, swipe and copy.">
          <div className="flex gap-2">
            {[...PRESETS, 50, 100].map((p) => (
              <button key={p} onClick={() => s.setDefaultStake(p)} aria-pressed={s.defaultStake === p} className={cx("num h-9 rounded-full px-3 text-sm font-semibold", s.defaultStake === p ? "bg-white text-black" : "border border-line")}>
                ${p}
              </button>
            ))}
          </div>
        </Row>
      </Card>

      <Card className="mt-6 px-5">
        <Row title="Account" body={me.data ? `${me.data.displayName} · ${shortAddr(me.data.address)} · ${me.data.role}` : "Not signed in"}>
          {me.data && (
            <Button
              variant="outline"
              loading={logout.isPending}
              onClick={() => logout.mutate(undefined, { onSettled: () => { disconnect(); toast.info("Signed out"); router.push("/app"); } })}
            >
              Sign out
            </Button>
          )}
        </Row>
        {IS_PAPER && (
          <Row title="Reset paper data" body="Wipes your paper balance, bets, parlays and history stored in this browser.">
            <Button variant="danger" onClick={() => setConfirmReset(true)}>Reset</Button>
          </Row>
        )}
      </Card>

      <Modal open={confirmReset} onClose={() => setConfirmReset(false)} title="Reset paper data?">
        <p className="text-sm text-mute">All paper balances, bets and history in this browser will be deleted. This can&apos;t be undone.</p>
        <div className="mt-6 flex gap-2">
          <Button className="flex-1" onClick={() => resetPaperData()}>Yes, reset</Button>
          <Button className="flex-1" variant="outline" onClick={() => setConfirmReset(false)}>Cancel</Button>
        </div>
      </Modal>
    </>
  );
}
