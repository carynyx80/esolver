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
import { Button, Card, Chip, Empty, Input, PageHeader, Skeleton, Stat, cx, useCopy } from "@/components/app/ui";
import { I } from "@/components/app/icons";

function Balances() {
  const me = useMe();
  const b = me.data?.balances;
  return (
    <div className="grid grid-cols-3 gap-3">
      <Stat label="Available" value={usd(b?.available)} accent />
      <Stat label="Locked in bets" value={usd(b?.locked)} />
      <Stat label="Withdrawing" value={usd(b?.withdrawing)} />
    </div>
  );
}

function Faucet() {
  const faucet = useFaucet();
  if (!IS_PAPER) return null;
  return (
    <Card className="flex flex-wrap items-center justify-between gap-4 border-lime/30 p-5">
      <div>
        <p className="font-display text-xl font-bold tracking-tight">Paper faucet</p>
        <p className="text-sm text-mute">Play money for paper mode. Real prices, zero risk.</p>
      </div>
      <div className="flex gap-2">
        {[100, 1000].map((d) => (
          <Button key={d} variant={d === 1000 ? "lime" : "outline"} loading={faucet.isPending && faucet.variables === toMicro(d)} onClick={() => faucet.mutate(toMicro(d))}>
            +${d.toLocaleString()}
          </Button>
        ))}
      </div>
    </Card>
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

  if (IS_PAPER) return <p className="text-xs text-mute">On-chain deposits are disabled in paper mode — use the faucet above.</p>;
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
        Wallet USDC: <span className="num text-white">{bal.data !== undefined ? Number(formatUnits(bal.data as bigint, USDC_DECIMALS)).toLocaleString("en-US", { maximumFractionDigits: 2 }) : "—"}</span> · from {shortAddr(address)} · gas paid in {ELYSIUM.nativeSymbol}
      </p>
      {write.data && (
        <a href={explorerTx(write.data)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-lime underline-offset-4 hover:underline">
          {receipt.isSuccess ? "Confirmed" : "Pending"} · {shortHash(write.data)} <I.external width={12} height={12} />
        </a>
      )}
      <p className="sr-only">Memo nonce {nonce}</p>
    </div>
  );
}

function Deposit() {
  const info = useDepositInfo();
  const me = useMe();
  const { copy, copied } = useCopy();
  return (
    <Card className="p-5">
      <h2 className="font-display text-2xl font-bold tracking-tight">Deposit</h2>
      <p className="mt-1 text-sm text-mute">Send bridged USDC on Elysium (chain {ELYSIUM.chainId}) to the company wallet.</p>
      {IS_PAPER ? (
        <p className="mt-4 rounded-xl border border-line p-3 text-sm text-mute">
          Paper mode: real deposits are switched off and nothing sent on-chain is credited here. Do not send real USDC. Use the paper faucet instead.
        </p>
      ) : info.isLoading || !info.data ? <Skeleton className="mt-4 h-28" /> : (
        <div className="mt-4 space-y-4">
          <div>
            <p className="text-[11px] uppercase tracking-widest text-mute">Company wallet</p>
            <div className="mt-1 flex items-center gap-2 rounded-xl border border-line bg-surface p-3">
              <code className="num min-w-0 flex-1 break-all text-sm">{info.data.companyWallet}</code>
              <button onClick={() => copy(info.data!.companyWallet)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line hover:border-white/40" aria-label="Copy address">
                {copied === info.data.companyWallet ? <I.check width={16} height={16} className="text-lime" /> : <I.copy width={16} height={16} />}
              </button>
            </div>
            <p className="mt-1 text-xs text-mute">
              Token <a className="underline-offset-2 hover:underline" href={explorerAddr(info.data.usdc)} target="_blank" rel="noreferrer">USDC {shortAddr(info.data.usdc)}</a> · {info.data.confirmations} confirmations
            </p>
          </div>
          <div className="rounded-xl border border-line p-3 text-sm">
            <p className="flex items-center gap-2"><span className="text-[11px] uppercase tracking-widest text-mute">Memo nonce</span><span className="num rounded bg-white/10 px-2 py-0.5">{info.data.memoNonce}</span>
              <button onClick={() => copy(String(info.data!.memoNonce))} className="text-mute hover:text-white" aria-label="Copy memo nonce">{copied === String(info.data.memoNonce) ? <I.check width={14} height={14} className="text-lime" /> : <I.copy width={14} height={14} />}</button>
            </p>
            <p className="mt-2 text-xs leading-relaxed text-mute">
              Deposits are matched to you by sender address: send from <span className="text-white">{shortAddr(me.data?.address)}</span> and it&apos;s automatic.
              Sending from another wallet or an exchange? Include your nonce as the memo, or as the last digits of the amount (micro-USDC), so we can match it.
            </p>
          </div>
          <SendUsdc to={info.data.companyWallet as `0x${string}`} nonce={info.data.memoNonce} />
        </div>
      )}
    </Card>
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
    <Card className="p-5">
      <h2 className="font-display text-2xl font-bold tracking-tight">Withdraw</h2>
      <p className="mt-1 text-sm text-mute">USDC on Elysium, sent from the company wallet by the withdrawal worker.</p>
      <div className="mt-4 space-y-3">
        <label className="block">
          <span className="text-[11px] uppercase tracking-widest text-mute">To address</span>
          <Input value={to} onChange={(e) => setTo(e.target.value.trim())} placeholder="0x…" className="num mt-1" />
        </label>
        <label className="block">
          <span className="flex justify-between text-[11px] uppercase tracking-widest text-mute">Amount <button type="button" className="normal-case tracking-normal text-lime" onClick={() => setAmount(String(Math.floor(avail / 10_000) / 100))}>Max {usd(avail)}</button></span>
          <div className="relative mt-1">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-mute">$</span>
            <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="0.00" className="num pl-6" />
          </div>
        </label>
        <ul className="space-y-0.5 text-xs text-mute">
          <li>Min {usd(LIMITS.WITHDRAW_MIN)} · daily max {usd(LIMITS.WITHDRAW_DAILY_MAX, { decimals: 0 })}</li>
          <li>Above {usd(LIMITS.WITHDRAW_ADMIN_APPROVAL_ABOVE, { decimals: 0 })} requires manual approval</li>
        </ul>
        <Button
          className="w-full"
          disabled={!!reason}
          loading={withdraw.isPending}
          onClick={() => withdraw.mutate({ toAddress: to, amount: micro }, { onSuccess: () => setAmount("") })}
        >
          {reason ?? `Withdraw ${usd(micro)}`}
        </Button>
      </div>
    </Card>
  );
}

function WithdrawalList() {
  const w = useWithdrawals();
  return (
    <Card className="p-5">
      <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-widest text-mute">Withdrawals</h3>
      {w.isLoading ? <Skeleton className="h-20" /> : !w.data?.length ? <p className="text-sm text-mute">No withdrawals yet.</p> : (
        <ul className="divide-y divide-line">
          {w.data.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
              <span className="num font-semibold">{usd(x.amount)}</span>
              <span className="text-mute">→ {shortAddr(x.toAddress)}</span>
              <Chip tone={/SENT|CONFIRMED|COMPLETE/i.test(x.status) ? "lime" : /REJECT|FAIL/i.test(x.status) ? "outline" : "mute"}>{x.status}</Chip>
              <span className="ml-auto text-xs text-mute">{timeAgo(x.createdAt)}</span>
              {x.txHash && (isRealTxHash(x.txHash)
                ? <a href={explorerTx(x.txHash)} target="_blank" rel="noreferrer" className="inline-flex w-full items-center gap-1 text-xs text-lime hover:underline">{shortHash(x.txHash)} <I.external width={12} height={12} /></a>
                : <span className="w-full text-xs text-mute">tx {x.txHash} (paper)</span>)}
            </li>
          ))}
        </ul>
      )}
    </Card>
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
    <Card className="p-5">
      <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-widest text-mute">Ledger history</h3>
      {ledger.isLoading ? <Skeleton className="h-32" /> : !rows.length ? (
        <Empty title="No activity yet" body={IS_PAPER ? "Grab paper USDC from the faucet to get started." : "Your deposits, bets and payouts will appear here."} />
      ) : (
        <ul className="max-h-[480px] divide-y divide-line overflow-y-auto">
          {rows.slice(0, 200).map(({ e, delta }) => (
            <li key={e.id} className="flex items-center gap-3 py-2.5 text-sm">
              <span className="w-36 shrink-0 truncate">{KIND_LABEL[e.kind] ?? e.kind}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-mute">{e.memo ?? e.ref}</span>
              <span className={cx("num font-semibold", delta > 0 ? "text-lime" : delta < 0 ? "text-white" : "text-mute")}>{delta ? usd(delta, { sign: true }) : "—"}</span>
              <span className="hidden w-16 text-right text-xs text-mute sm:block">{timeAgo(e.createdAt)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-mute">Balances are derived from a double-entry ledger. Amounts shown are changes to your available balance.</p>
    </Card>
  );
}

export default function WalletPage() {
  return (
    <AuthGate title="Sign in to open your wallet">
      <PageHeader title="Wallet" sub="Deposit, withdraw and track every cent." />
      <div className="space-y-6">
        <Balances />
        <Faucet />
        <div className="grid gap-6 lg:grid-cols-2">
          <Deposit />
          <div className="space-y-6"><Withdraw /><WithdrawalList /></div>
        </div>
        <Ledger />
      </div>
    </AuthGate>
  );
}
