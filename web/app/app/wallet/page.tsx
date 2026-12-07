"use client";
import { useEffect, useState } from "react";
import { useAccount, useSwitchChain, useWaitForTransactionReceipt, useWriteContract, useReadContract } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { parseUnits, isAddress, formatUnits } from "viem";
import { LIMITS, ELYSIUM, USDC_DECIMALS, type LedgerEntry } from "@called/core";
import { useDepositInfo, useFaucet, useLedger, useMe, useWithdraw, useWithdrawals } from "@/lib/client/hooks";
import { IS_PAPER } from "@/lib/client";
import { toast, errMsg } from "@/lib/client/store";
import { usd, toMicro, shortAddr, explorerTx, explorerAddr, isRealTxHash, timeAgo, shortHash } from "@/lib/format";
import { elysium, USDC_ADDRESS, erc20Abi } from "@/lib/wagmi";
import { AuthGate } from "@/components/app/auth";
import { Button, Chip, Empty, Input, Label, PageHeader, SectionHead, Skeleton, Th, cx, useCopy } from "@/components/app/ui";
import { I } from "@/components/app/icons";

function Balances() {
  const me = useMe();
  const b = me.data?.balances;
  const total = b ? b.available + b.locked + b.withdrawing : null;
  const rows: [string, number | undefined, string][] = [
    ["Available", b?.available, "Ready to bet or withdraw"],
    ["Locked in bets", b?.locked, "Open singles and parlays"],
    ["Withdrawing", b?.withdrawing, "Queued for the withdrawal worker"],
  ];
  return (
    <section>
      <SectionHead title="Balances" right={IS_PAPER ? <Chip tone="signal">Paper USDC</Chip> : <span className="caps mb-0.5 text-[10px] text-mute">USDC · Elysium</span>} />
      <table className="w-full bg-card text-[14px]">
        <tbody>
          {rows.map(([k, v, note], i) => (
            <tr key={k} className="border-b border-rule">
              <td className="py-2.5 pl-3">
                <span className={cx("font-medium", i === 0 && "text-ink")}>{k}</span>
                <span className="ml-2 hidden text-[12px] text-mute 2xl:inline">{note}</span>
              </td>
              <td className={cx("num py-2.5 pr-3 text-right", i === 0 ? "text-[20px] font-semibold" : "text-ink-2")}>{me.data ? usd(v) : "—"}</td>
            </tr>
          ))}
          <tr className="border-b-2 border-double border-rule-strong">
            <td className="caps py-2.5 pl-3 text-ink">Total</td>
            <td className="num py-2.5 pr-3 text-right font-semibold">{total != null ? usd(total) : "—"}</td>
          </tr>
        </tbody>
      </table>
    </section>
  );
}

function Faucet() {
  const faucet = useFaucet();
  if (!IS_PAPER) return null;
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 border border-rule-strong bg-card px-4 py-3 dotgrid">
      <div>
        <p className="caps text-signal-ink">Paper faucet</p>
        <p className="font-serif text-[26px] leading-none tracking-display">Top up the paper bankroll.</p>
        <p className="mt-1 text-[13px] text-ink-2">Play money for paper mode. Real prices, zero risk.</p>
      </div>
      <div className="flex gap-2">
        {[100, 1000].map((d) => (
          <Button key={d} variant={d === 1000 ? "signal" : "outline"} loading={faucet.isPending && faucet.variables === toMicro(d)} onClick={() => faucet.mutate(toMicro(d))}>
            <span className="num">+${d.toLocaleString()}</span>
          </Button>
        ))}
      </div>
    </section>
  );
}

function SendUsdc({ to, nonce }: { to: `0x${string}`; nonce: number }) {
  const { address, chainId, isConnected } = useAccount();
  const { openConnectModal } = useConnectModal();
  const { switchChainAsync } = useSwitchChain();
  const [amount, setAmount] = useState("");
  const write = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash: write.data, chainId: elysium.id });
  const bal = useReadContract({ address: USDC_ADDRESS, abi: erc20Abi, functionName: "balanceOf", args: address ? [address] : undefined, chainId: elysium.id, query: { enabled: !!address && !IS_PAPER } });

  useEffect(() => {
    if (receipt.isSuccess) toast.success("Deposit sent", `Credited after ${LIMITS.DEPOSIT_CONFIRMATIONS} confirmations.`);
  }, [receipt.isSuccess]);

  if (IS_PAPER) return <p className="text-xs text-mute">On-chain deposits are disabled in paper mode. Use the faucet above.</p>;
  if (!isConnected) return <Button variant="outline" onClick={() => openConnectModal?.()}><I.wallet width={16} height={16} /> Connect wallet to send</Button>;

  const send = async () => {
    try {
      const v = Number(amount);
      if (!Number.isFinite(v) || v <= 0) throw new Error("Enter an amount");
      if (chainId !== elysium.id) await switchChainAsync({ chainId: elysium.id });
      await write.writeContractAsync({ address: USDC_ADDRESS, abi: erc20Abi, functionName: "transfer", args: [to, parseUnits(amount, USDC_DECIMALS)], chainId: elysium.id });
    } catch (e) {
      const m = errMsg(e);
      toast.error("Transfer failed", /reject|denied/i.test(m) ? "Transaction rejected in wallet." : m.split("\n")[0]);
    }
  };
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-mute">$</span>
          <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="Amount" className="num pl-6" aria-label="Deposit amount (USDC)" />
        </div>
        <Button onClick={send} loading={write.isPending || receipt.isLoading}>Send USDC</Button>
      </div>
      <p className="text-xs text-mute">
        Wallet USDC: <span className="num text-ink">{bal.data !== undefined ? Number(formatUnits(bal.data as bigint, USDC_DECIMALS)).toLocaleString("en-US", { maximumFractionDigits: 2 }) : "—"}</span> · from {shortAddr(address)} · gas paid in {ELYSIUM.nativeSymbol}
      </p>
      {write.data && (
        <a href={explorerTx(write.data)} target="_blank" rel="noreferrer" className="num inline-flex items-center gap-1 text-xs text-ink underline underline-offset-4">
          {receipt.isSuccess ? "Confirmed" : "Pending"} · {shortHash(write.data)} <I.external width={12} height={12} />
        </a>
      )}
      <p className="sr-only">Memo nonce {nonce}</p>
    </div>
  );
}

function Deposit() {
  const info = useDepositInfo(!IS_PAPER);
  const me = useMe();
  const { copy, copied } = useCopy();
  return (
    <section>
      <SectionHead serif title="Deposit" right={<span className="caps mb-1 text-[10px] text-mute">Chain {ELYSIUM.chainId}</span>} />
      <div className="bg-card p-4">
        <p className="text-[13px] text-ink-2">Send bridged USDC on Elysium to the company wallet. Credited after confirmations.</p>
        {IS_PAPER ? (
          <div className="mt-4 border-l-[3px] border-signal bg-signal-soft px-3 py-3 text-[13px] text-signal-ink">
            <p className="caps">Paper mode</p>
            <p className="mt-1">Real deposits are switched off and nothing sent on-chain is credited here. <strong>Do not send real USDC.</strong> Use the paper faucet instead.</p>
          </div>
        ) : info.isLoading || !info.data ? <Skeleton className="mt-4 h-28" /> : (
          <div className="mt-4 space-y-4">
            <div>
              <Label>Company wallet</Label>
              <div className="flex items-center gap-2 border border-rule bg-paper p-2.5">
                <code className="num min-w-0 flex-1 break-all text-[13px]">{info.data.companyWallet}</code>
                <button onClick={() => copy(info.data!.companyWallet)} className="grid h-8 w-8 shrink-0 place-items-center border border-rule bg-card hover:border-ink" aria-label="Copy address">
                  {copied === info.data.companyWallet ? <I.check width={15} height={15} className="text-yes" /> : <I.copy width={15} height={15} />}
                </button>
              </div>
              <p className="mt-1 text-[11px] text-mute">
                Token <a className="num underline-offset-2 hover:underline" href={explorerAddr(info.data.usdc)} target="_blank" rel="noreferrer">USDC {shortAddr(info.data.usdc)}</a> · {info.data.confirmations} confirmations
              </p>
            </div>
            <div className="border border-rule p-3 text-[13px]">
              <p className="flex items-center gap-2"><span className="caps text-mute">Memo nonce</span><span className="num bg-paper-2 px-2 py-0.5 font-semibold">{info.data.memoNonce}</span>
                <button onClick={() => copy(String(info.data!.memoNonce))} className="text-mute hover:text-ink" aria-label="Copy memo nonce">{copied === String(info.data.memoNonce) ? <I.check width={14} height={14} className="text-yes" /> : <I.copy width={14} height={14} />}</button>
              </p>
              <p className="mt-2 text-[12px] leading-relaxed text-ink-2">
                Deposits are matched by sender address: send from <span className="num text-ink">{shortAddr(me.data?.address)}</span> and it&apos;s automatic.
                Sending from another wallet or an exchange? Include your nonce as the memo, or as the last digits of the amount (micro-USDC), so we can match it.
              </p>
            </div>
            <SendUsdc to={info.data.companyWallet as `0x${string}`} nonce={info.data.memoNonce} />
          </div>
        )}
      </div>
    </section>
  );
}

function Withdraw() {
  const me = useMe();
  const { address } = useAccount();
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const withdraw = useWithdraw();
  useEffect(() => { if (!to) setTo(address ?? (me.data?.address && isAddress(me.data.address, { strict: false }) ? me.data.address : "")); }, [address, me.data?.address]); // eslint-disable-line react-hooks/exhaustive-deps
  const micro = toMicro(Number(amount) || 0);
  const avail = me.data?.balances.available ?? 0;
  const reason = !isAddress(to, { strict: false }) ? "Enter a valid address" : micro < LIMITS.WITHDRAW_MIN ? `Min ${usd(LIMITS.WITHDRAW_MIN)}` : micro > avail ? "Exceeds available balance" : micro > LIMITS.WITHDRAW_DAILY_MAX ? `Daily max ${usd(LIMITS.WITHDRAW_DAILY_MAX, { decimals: 0 })}` : null;
  return (
    <section>
      <SectionHead serif title="Withdraw" right={<span className="caps mb-1 text-[10px] text-mute">USDC · Elysium</span>} />
      <div className="space-y-3 bg-card p-4">
        <p className="text-[13px] text-ink-2">Sent from the company wallet by the withdrawal worker.</p>
        <label className="block">
          <Label>To address</Label>
          <Input value={to} onChange={(e) => setTo(e.target.value.trim())} placeholder="0x…" className="num" />
        </label>
        <label className="block">
          <Label right={<button type="button" className="num normal-case tracking-normal text-ink underline underline-offset-2" onClick={() => setAmount(String(Math.floor(avail / 10_000) / 100))}>Max {usd(avail)}</button>}>Amount</Label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-mute">$</span>
            <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="0.00" className="num pl-6" />
          </div>
        </label>
        <ul className="num space-y-0.5 text-[11px] text-mute">
          <li>Min {usd(LIMITS.WITHDRAW_MIN)} · daily max {usd(LIMITS.WITHDRAW_DAILY_MAX, { decimals: 0 })}</li>
          <li>Above {usd(LIMITS.WITHDRAW_ADMIN_APPROVAL_ABOVE, { decimals: 0 })} needs manual approval</li>
        </ul>
        <Button
          className="w-full"
          size="lg"
          disabled={!!reason}
          loading={withdraw.isPending}
          onClick={() => withdraw.mutate({ toAddress: to, amount: micro }, { onSuccess: () => setAmount("") })}
        >
          {reason ?? <>Withdraw <span className="num">{usd(micro)}</span></>}
        </Button>
      </div>
    </section>
  );
}

function WithdrawalList() {
  const w = useWithdrawals();
  return (
    <section>
      <SectionHead title="Withdrawals" />
      {w.isLoading ? <Skeleton className="mt-2 h-20" /> : !w.data?.length ? <p className="bg-card px-3 py-5 text-[13px] text-mute">No withdrawals filed.</p> : (
        <div className="overflow-x-auto bg-card">
          <table className="w-full min-w-[440px] text-[13px]">
            <thead><tr><Th className="pl-3">Amount</Th><Th>To</Th><Th>Status</Th><Th align="right" className="pr-3">Tx</Th></tr></thead>
            <tbody>
              {w.data.map((x) => (
                <tr key={x.id} className="border-t border-rule">
                  <td className="py-2.5 pl-3"><span className="num font-semibold">{usd(x.amount)}</span><span className="num block text-[11px] text-mute">{timeAgo(x.createdAt)}</span></td>
                  <td className="num py-2.5 text-ink-2">{shortAddr(x.toAddress)}</td>
                  <td className="py-2.5"><Chip tone={/SENT|CONFIRMED|COMPLETE/i.test(x.status) ? "yes" : /REJECT|FAIL/i.test(x.status) ? "signal" : "mute"}>{x.status.replace(/_/g, " ")}</Chip></td>
                  <td className="py-2.5 pr-3 text-right">
                    {!x.txHash ? <span className="text-mute">—</span> : isRealTxHash(x.txHash)
                      ? <a href={explorerTx(x.txHash)} target="_blank" rel="noreferrer" className="num inline-flex items-center gap-1 text-[12px] text-ink underline underline-offset-2">{shortHash(x.txHash)} <I.external width={11} height={11} /></a>
                      : <span className="num text-[11px] text-mute" title={x.txHash}>paper tx</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

const KIND_LABEL: Record<string, string> = {
  DEPOSIT: "Deposit", BET: "Bet", PARLAY: "Parlay", CASHOUT: "Cash-out", PAYOUT: "Payout", REFUND: "Refund", FEE: "Fee",
  WITHDRAW_REQUEST: "Withdrawal requested", WITHDRAW_SENT: "Withdrawal sent", WITHDRAW_REJECT: "Withdrawal rejected", JACKPOT: "Jackpot",
};

function Ledger() {
  const me = useMe();
  const ledger = useLedger();
  const myAvail = me.data ? `user:${me.data.id}:available` : "";
  const rows = (ledger.data ?? []).map((e: LedgerEntry) => ({ e, delta: e.lines.filter((l) => l.account === myAvail).reduce((s, l) => s + l.amount, 0) }));
  return (
    <section>
      <SectionHead serif title="Ledger" right={<span className="caps mb-1 text-[10px] text-mute">Double-entry · {rows.length} entries</span>} />
      {ledger.isLoading ? <Skeleton className="mt-2 h-32" /> : !rows.length ? (
        <Empty kicker="Clean books" title="No activity yet." body={IS_PAPER ? "Grab paper USDC from the faucet to get started." : "Deposits, bets and payouts will be entered here."} />
      ) : (
        <div className="max-h-[520px] overflow-auto bg-card">
          <table className="w-full min-w-[520px] text-[13px]">
            <thead className="sticky top-0 bg-card"><tr><Th className="pl-3">Entry</Th><Th>Memo</Th><Th align="right">Change</Th><Th align="right" className="pr-3">When</Th></tr></thead>
            <tbody>
              {rows.slice(0, 200).map(({ e, delta }, i) => (
                <tr key={e.id} className={cx("border-t border-rule", i % 2 === 1 && "bg-paper/50")}>
                  <td className="py-2 pl-3 font-medium">{KIND_LABEL[e.kind] ?? e.kind}</td>
                  <td className="max-w-[280px] truncate py-2 text-[12px] text-mute">{e.memo ?? e.ref}</td>
                  <td className={cx("num py-2 text-right font-semibold", delta > 0 ? "text-yes" : delta < 0 ? "text-ink" : "text-mute")}>{delta ? usd(delta, { sign: true }) : "—"}</td>
                  <td className="num py-2 pr-3 text-right text-[11px] text-mute">{timeAgo(e.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-[11px] text-mute">Amounts are changes to your available balance.</p>
    </section>
  );
}

export default function WalletPage() {
  return (
    <AuthGate title="Sign in to open your wallet">
      <PageHeader kicker="Portfolio" title="Wallet" sub="Deposit, withdraw and track every cent." />
      <div className="space-y-8">
        <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
          <Balances />
          <div className="space-y-6"><Faucet /><WithdrawalList /></div>
        </div>
        <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
          <Withdraw />
          <Deposit />
        </div>
        <Ledger />
      </div>
    </AuthGate>
  );
}
