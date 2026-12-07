"use client";
import { useEffect, useState } from "react";
import { useDisconnect } from "wagmi";
import { useRouter } from "next/navigation";
import { useAuthActions, useMe } from "@/lib/client/hooks";
import { IS_PAPER, resetPaperData } from "@/lib/client";
import { readMuted, writeMuted, useSettings, toast } from "@/lib/client/store";
import { shortAddr } from "@/lib/format";
import { Button, PageHeader, SectionHead, Toggle, Modal, cx } from "@/components/app/ui";
import { PRESETS } from "@/components/app/bet-panel";

function Row({ title, body, children }: { title: string; body?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-rule bg-card px-4 py-4">
      <div className="min-w-0">
        <p className="text-[14px] font-semibold">{title}</p>
        {body && <p className="text-[13px] text-ink-2">{body}</p>}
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
      <PageHeader kicker="Desk" title="Settings" sub="Defaults for your slip, sound and account." />
      <SectionHead title="Preferences" />
      <div>
        <Row title="Mute sounds" body="Silences the Enter App cinematic and in-app sounds. Shared with the homepage.">
          <Toggle checked={muted} onChange={(b) => { setMuted(b); writeMuted(b); }} label="Mute sounds" />
        </Row>
        <Row title="Anonymous by default" body="New bets hide your wallet and size from the public feed and leaderboard.">
          <Toggle checked={s.defaultPrivate} onChange={s.setDefaultPrivate} label="Anonymous by default" />
        </Row>
        <Row title="Default stake" body="Pre-selected amount on tickets, swipe and copy.">
          <div className="flex divide-x divide-rule-strong border border-rule-strong">
            {[...PRESETS, 50, 100].map((p) => (
              <button key={p} onClick={() => s.setDefaultStake(p)} aria-pressed={s.defaultStake === p} className={cx("num h-8 px-3 text-[13px] font-semibold", s.defaultStake === p ? "bg-ink text-paper" : "bg-card hover:bg-paper-2")}>
                ${p}
              </button>
            ))}
          </div>
        </Row>
      </div>

      <SectionHead title="Account" className="mt-8" />
      <div>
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
      </div>

      <Modal open={confirmReset} onClose={() => setConfirmReset(false)} title="Reset paper data?">
        <p className="text-sm text-ink-2">All paper balances, bets and history in this browser will be deleted. This can&apos;t be undone.</p>
        <div className="mt-6 flex gap-2">
          <Button className="flex-1" variant="signal" onClick={() => resetPaperData()}>Yes, reset</Button>
          <Button className="flex-1" variant="outline" onClick={() => setConfirmReset(false)}>Cancel</Button>
        </div>
      </Modal>
    </>
  );
}
