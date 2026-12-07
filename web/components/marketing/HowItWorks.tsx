import { SectionHead, WRAP } from "./ui";

export interface HowFacts {
  chainName: string;
  chainId: number;
  confirmations: number;
  betFeePct: number;
  cashoutFeePct: number;
}

const Row = ({ k, v, strong }: { k: string; v: React.ReactNode; strong?: boolean }) => (
  <div className="flex items-baseline justify-between gap-3 border-t border-dashed border-rule py-1.5 first:border-t-0">
    <span className="text-[12px] text-mute">{k}</span>
    <span className={`num text-[12.5px] ${strong ? "font-semibold text-ink" : "text-ink-2"}`}>{v}</span>
  </div>
);

function Snippet({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <figure className="mt-8 rounded-sm border border-ink bg-card shadow-hard-sm">
      <figcaption className="caps flex items-center justify-between border-b border-rule px-3 py-2 !text-[10px] text-mute">
        <span className="text-ink">{title}</span>
        <span>Illustration</span>
      </figcaption>
      <div className="p-3">{children}</div>
    </figure>
  );
}

export function HowItWorks({ facts }: { facts: HowFacts }) {
  // illustrative numbers, computed rather than invented: $50 at 41¢ → 121.95 shares
  const stake = 50;
  const price = 0.41;
  const shares = (stake * (1 - facts.betFeePct / 100)) / price;
  const held = 120;
  const avg = 0.52;
  const bid = 0.68;
  const gross = held * bid;
  const net = gross * (1 - facts.cashoutFeePct / 100);
  const pnl = net - held * avg;

  const steps = [
    {
      n: "1",
      title: "Deposit",
      body: `Send USDC on ${facts.chainName}. It's credited to your balance after ${facts.confirmations} confirmations, no bridging gymnastics.`,
      snippet: (
        <Snippet title="Deposit receipt">
          <Row k="Amount" v="250.00 USDC" strong />
          <Row k="Network" v={`${facts.chainName} · ${facts.chainId}`} />
          <Row k="Confirmations" v={`${facts.confirmations}/${facts.confirmations}`} />
          <div className="mt-2 flex items-center justify-between rounded-sm bg-yes-soft px-2 py-1.5">
            <span className="caps !text-[10px] text-yes-ink">Credited</span>
            <span className="num text-[12.5px] font-semibold text-yes-ink">+$250.00</span>
          </div>
        </Snippet>
      ),
    },
    {
      n: "2",
      title: "Call it",
      body: "Pick YES or NO and tap. The quote you see is the fill you get: instant, from our book, hedged on Hyperliquid behind the scenes.",
      snippet: (
        <Snippet title="Bet ticket">
          <p className="text-[13px] font-medium leading-snug">BTC above $100,000 on Dec 31?</p>
          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            <span className="num flex h-8 items-center justify-center rounded-sm bg-yes text-[12.5px] font-semibold text-white">YES 41¢</span>
            <span className="num flex h-8 items-center justify-center rounded-sm bg-no-soft text-[12.5px] font-medium text-no-ink">NO 59¢</span>
          </div>
          <div className="mt-2.5">
            <Row k="Stake" v={`$${stake.toFixed(2)}`} />
            <Row k={`Shares (after ${facts.betFeePct}% fee)`} v={shares.toFixed(2)} />
            <Row k="Pays if YES" v={`$${shares.toFixed(2)}`} strong />
          </div>
          <span className="mt-2 flex h-8 items-center justify-center rounded-sm bg-ink text-[12.5px] font-semibold text-paper">Place call</span>
        </Snippet>
      ),
    },
    {
      n: "3",
      title: "Cash out",
      body: "Hold to settlement and winning shares pay $1, or sell back at the live bid any time until 30 minutes before close.",
      snippet: (
        <Snippet title="Open position">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[13px] font-medium leading-snug">Fed cuts rates in December?</p>
            <span className="num shrink-0 rounded-sm bg-yes-soft px-1.5 py-0.5 text-[11px] font-semibold text-yes-ink">YES</span>
          </div>
          <div className="mt-2.5">
            <Row k="Shares · avg" v={`${held} · ${Math.round(avg * 100)}¢`} />
            <Row k="Live bid" v={`${Math.round(bid * 100)}¢ ▲`} />
            <Row k="P&L after fee" v={<span className="text-yes">+${pnl.toFixed(2)}</span>} strong />
          </div>
          <span className="num mt-2 flex h-8 items-center justify-center rounded-sm bg-signal text-[12.5px] font-semibold text-white">Cash out ${net.toFixed(2)}</span>
        </Snippet>
      ),
    },
  ];

  return (
    <section id="how" aria-labelledby="how-title" className={`${WRAP} scroll-mt-16 pt-20 sm:pt-28`}>
      <SectionHead
        id="how-title"
        folio="02"
        kicker="How it works"
        title={
          <>
            Three moves. <em className="italic">That&apos;s it.</em>
          </>
        }
        deck="No order books, no counterparties to wait on. Deposit, call it, and cash out whenever the board moves your way."
      />
      <ol className="mt-12 grid border-t border-rule md:grid-cols-3">
        {steps.map((st, i) => (
          <li key={st.n} className={`flex flex-col py-8 md:px-8 md:py-10 ${i > 0 ? "border-t border-rule md:border-l md:border-t-0" : "md:pl-0"} ${i === 2 ? "md:pr-0" : ""}`}>
            <div className="flex items-baseline gap-4">
              <span className="font-serif text-[64px] leading-[0.8] text-signal">{st.n}</span>
              <h3 className="font-serif text-[34px] leading-none tracking-[-0.02em]">{st.title}</h3>
            </div>
            <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-ink-2">{st.body}</p>
            <div className="mt-auto">{st.snippet}</div>
          </li>
        ))}
      </ol>
    </section>
  );
}
