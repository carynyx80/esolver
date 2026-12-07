import type { LeaderRow } from "@called/core";
import { EnterAppButton } from "./EnterAppButton";
import { usd } from "./format";
import { PaperBadge, SectionHead } from "./ui";

export function Leaderboard({ rows, paper }: { rows: LeaderRow[]; paper: boolean }) {
  return (
    <section id="leaderboard" aria-labelledby="lb-title" className="scroll-mt-16">
      <SectionHead
        compact
        id="lb-title"
        folio="05"
        kicker="Leaderboard"
        aside={paper ? <PaperBadge /> : undefined}
        title={
          <>
            Top <em className="italic">callers.</em>
          </>
        }
        deck="Ranked by realized P&L. Private bettors print as Anonymous. Follow any of them and copy their next call."
      />
      <table className="mt-8 w-full border-t border-rule-strong text-left">
        <thead className="caps !text-[10px] text-mute">
          <tr className="border-b border-rule">
            <th scope="col" className="w-10 py-2 font-semibold">Rk</th>
            <th scope="col" className="py-2 font-semibold">Caller</th>
            <th scope="col" className="hidden py-2 font-semibold sm:table-cell">Win rate</th>
            <th scope="col" className="hidden py-2 text-right font-semibold md:table-cell">Streak</th>
            <th scope="col" className="py-2 text-right font-semibold">P&amp;L</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.rank} className="border-b border-rule even:bg-paper-2/60">
              <td className={`py-3.5 font-serif text-[26px] leading-none ${r.rank === 1 ? "text-signal" : "text-ink"}`}>{r.rank}</td>
              <td className="py-3.5 pr-3">
                <div className="text-[14.5px] font-semibold leading-tight">{r.user ? r.user.displayName : "Anonymous"}</div>
                <div className="num mt-0.5 text-[11.5px] text-mute">{r.user ? r.user.address : "private bettor"}</div>
              </td>
              <td className="hidden py-3.5 pr-4 sm:table-cell">
                <div className="flex items-center gap-2.5">
                  <span className="num w-12 text-[13px] font-medium">{(r.winRate * 100).toFixed(1)}%</span>
                  <span className="block h-[5px] w-16 overflow-hidden rounded-[1px] bg-paper-3" aria-hidden>
                    <span className="block h-full bg-yes" style={{ width: `${r.winRate * 100}%` }} />
                  </span>
                  <span className="num text-[11.5px] text-mute">
                    {r.wins}/{r.bets}
                  </span>
                </div>
              </td>
              <td className="num hidden py-3.5 text-right text-[13px] text-ink-2 md:table-cell">{r.user?.streak ? `${r.user.streak}W` : "—"}</td>
              <td className={`num py-3.5 text-right text-[15px] font-semibold ${r.pnl >= 0 ? "text-yes" : "text-ink"}`}>
                {r.pnl >= 0 ? "+" : "−"}
                {usd(Math.abs(r.pnl))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 flex justify-end">
        <EnterAppButton variant="bare" className="caps text-ink transition-colors hover:text-signal">
          Full leaderboard →
        </EnterAppButton>
      </div>
    </section>
  );
}
